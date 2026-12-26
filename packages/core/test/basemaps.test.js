import test from 'node:test';
import assert from 'node:assert/strict';
import { BASEMAP_PRIORITY, MAP_PROVIDERS } from '../src/basemap-config.js';
import { BASEMAP_CATEGORIES, BASEMAPS, basemapFailureKey, basemapFailureReason, basemapItemState, basemapPixelRatio, basemapRetryDelay, CARTO_DARK_NAME, createBasemapCatalog, ESRI_HYBRID_NAME, FORBIDDEN_STATUS, forbiddenBasemaps, isPublicKeyFailure, MAPTILER_HYBRID_NAME, mergeApiKeys, normalizeBasemapSelection, OPENFREEMAP_NAME, OPENSTREETMAP_NAME, rasterTileUrls, resolveBasemap, sanitizeApiKey, sanitizeCustomApiKeys, withBasemapFailure, withoutBasemapFailure } from '../src/basemaps.js';

const OPENFREEMAP_DARK_NAME = MAP_PROVIDERS.openFreeMap.maps.dark.name;

test('basemap config: names are unique, categories and priorities exist, and only a cacheable map may be offered offline', () => {
	const maps = Object.values(MAP_PROVIDERS).flatMap(provider => Object.values(provider.maps));
	const names = maps.map(map => map.name);

	assert.equal(new Set(names).size, names.length);
	for (const { name, category } of maps) assert.ok(BASEMAP_CATEGORIES.includes(category), name);
	for (const [id, provider] of Object.entries(MAP_PROVIDERS)) assert.ok(provider.permanentCache || !provider.offline, id);
	for (const name of [...BASEMAP_PRIORITY.web, ...BASEMAP_PRIORITY.app]) assert.ok(names.includes(name), name);
});

test('only the placeholders of the tiles are left in the address of a map', () => {
	const { basemaps } = createBasemapCatalog({ esriApiKey: 'abcdefgh', maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh', maptilerHybridMapId: 'id' });

	assert.equal(basemaps.length, BASEMAPS.length);
	for (const { name, group, url } of basemaps) assert.doesNotMatch(group === 'tiles' ? url.replace(/\{[zxysr]\}/g, '') : url, /[{}]|undefined|null/, name);
});

test('raster tile addresses are written out for every subdomain, with the retina suffix in its place', () => {
	assert.deepEqual(rasterTileUrls({ url: 'https://{s}.example.org/{z}/{x}/{y}{r}.png', subdomains: 'ab' }, '@2x'), [
		'https://a.example.org/{z}/{x}/{y}@2x.png',
		'https://b.example.org/{z}/{x}/{y}@2x.png',
	]);
	assert.deepEqual(rasterTileUrls({ url: 'https://example.org/{z}/{x}/{y}.png' }, '@2x'), ['https://example.org/{z}/{x}/{y}.png']);
});

test('a map gets a denser canvas only where MapLibre would blur its "@2x" tiles', () => {
	const { byName } = createBasemapCatalog({ cartoApiKey: 'abcdefgh' });
	const ratios = name => [0.8, 1, 1.1, 1.25, 1.5, 3].map(ratio => basemapPixelRatio(byName(name), ratio));
	assert.deepEqual(ratios(CARTO_DARK_NAME), [0.8, 1, 2, 2, 2, 3]);
	assert.deepEqual(ratios(OPENSTREETMAP_NAME), [0.8, 1, 1.1, 1.25, 1.5, 3]);
	assert.deepEqual(ratios(OPENFREEMAP_NAME), [0.8, 1, 1.1, 1.25, 1.5, 3]);
});

test('the offline mark follows the provider terms and only applies to a client that keeps tiles', () => {
	const keys = { maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' };
	const offline = createBasemapCatalog({ ...keys, cachesTiles: true }).listed.filter(item => item.offline).map(item => item.name);
	assert.deepEqual(offline, [OPENFREEMAP_NAME, OPENFREEMAP_DARK_NAME]);
	assert.ok(createBasemapCatalog(keys).listed.every(item => !item.offline));
});

test('basemap catalog without keys defaults to the keyless OpenFreeMap Dark', () => {
	const catalog = createBasemapCatalog({});
	assert.equal(catalog.defaultName, OPENFREEMAP_DARK_NAME);
	assert.deepEqual(catalog.fallbackChain, [OPENFREEMAP_DARK_NAME, OPENSTREETMAP_NAME]);
	assert.equal(catalog.byName(ESRI_HYBRID_NAME), undefined);
	assert.equal(catalog.isMissingKey(ESRI_HYBRID_NAME), true);
	assert.equal(catalog.isMissingKey(OPENSTREETMAP_NAME), false);
	assert.equal(catalog.isMissingKey('Unknown map'), false);

	const esri = catalog.listed.find(item => item.name === ESRI_HYBRID_NAME);
	assert.equal(esri.disabled, true);
	assert.deepEqual(catalog.listed.find(item => item.name === OPENFREEMAP_NAME), { name: OPENFREEMAP_NAME, group: 'vector', category: 'maps', offline: false, onlineOnly: false, disabled: false, isDefault: false });
});

test('the default is the first available map by priority: Esri, MapTiler Hybrid, OpenFreeMap Dark, OpenStreetMap, CARTO Dark', () => {
	const all = createBasemapCatalog({ esriApiKey: ' abc ', maptilerApiKey: 'm&t', cartoApiKey: 'ct', maptilerHybridMapId: 'id', mapLanguage: 'pl' });
	assert.equal(all.defaultName, ESRI_HYBRID_NAME);
	assert.deepEqual(all.fallbackChain, [ESRI_HYBRID_NAME, MAPTILER_HYBRID_NAME, OPENFREEMAP_DARK_NAME, OPENSTREETMAP_NAME, CARTO_DARK_NAME]);
	assert.match(all.byName(ESRI_HYBRID_NAME).url, /language=pl&token=abc$/);
	assert.match(all.byName(MAPTILER_HYBRID_NAME).url, /maps\/id\/style\.json\?key=m%26t$/);

	assert.equal(createBasemapCatalog({ cartoApiKey: 'abcdefgh' }).defaultName, OPENFREEMAP_DARK_NAME);
	assert.equal(createBasemapCatalog({ maptilerApiKey: 'abcdefgh' }).defaultName, MAPTILER_HYBRID_NAME);
});

test('the app defaults to the map it can save for use without a connection, with or without keys', () => {
	for (const keys of [{}, { esriApiKey: 'abcdefgh', maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' }]) {
		const catalog = createBasemapCatalog({ ...keys, cachesTiles: true });
		assert.equal(catalog.defaultName, OPENFREEMAP_DARK_NAME);
		assert.equal(catalog.byName(catalog.defaultName).offline, true);
		// Online-only maps come after all the maps that can be kept.
		const onlineOnly = catalog.fallbackChain.map(name => catalog.byName(name).onlineOnly);
		assert.deepEqual(onlineOnly, [...onlineOnly].sort((a, b) => a - b));
	}
});

test('the switcher groups variants in the same order on both platforms regardless of keys', () => {
	const expected = BASEMAPS.map(item => item.name);
	for (const options of [{}, { cachesTiles: true, maptilerApiKey: 'key' }]) {
		const { listed } = createBasemapCatalog(options);
		assert.deepEqual(listed.map(item => item.name), expected);
		for (const name of ['OpenFreeMap', 'VersaTiles', 'MapTiler Topo']) {
			assert.equal(expected[expected.indexOf(name) + 1], name + ' Dark');
		}
	}
});

test('vector variants respect keys, offline area support and platform availability', () => {
	const web = createBasemapCatalog();
	const app = createBasemapCatalog({ cachesTiles: true, maptilerApiKey: 'key&test' });
	for (const name of ['VersaTiles', 'VersaTiles Dark', 'OpenFreeMap Dark']) {
		assert.equal(web.byName(name).group, 'vector');
		assert.equal(app.byName(name).offline, name === OPENFREEMAP_DARK_NAME);
		assert.equal(app.byName(name).onlineOnly, name.startsWith('VersaTiles'));
	}
	for (const name of ['MapTiler Topo', 'MapTiler Topo Dark']) {
		assert.equal(web.isMissingKey(name), true);
		assert.equal(app.byName(name).logo.id, 'maptiler');
		assert.match(app.byName(name).url, /key=key%26test$/);
	}
});

test('a suspended map is not offered, and a saved choice of it follows the default', () => {
	const { name } = MAP_PROVIDERS.openTopoMap.maps.vector;
	const catalog = createBasemapCatalog();

	assert.equal(catalog.byName(name), undefined);
	assert.ok(!catalog.listed.some(item => item.name === name));
	assert.equal(catalog.isMissingKey(name), false);
	assert.equal(resolveBasemap({ catalog, selected: name }).active, catalog.defaultName);
});

test('a map that fails is replaced by the next one by priority', () => {
	const catalog = createBasemapCatalog({ esriApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' });
	assert.deepEqual(resolveBasemap({ catalog, selected: null }), { wanted: ESRI_HYBRID_NAME, active: ESRI_HYBRID_NAME, usingFallback: false, followsDefault: true });
	assert.deepEqual(resolveBasemap({ catalog, selected: ESRI_HYBRID_NAME }), { wanted: ESRI_HYBRID_NAME, active: ESRI_HYBRID_NAME, usingFallback: false, followsDefault: false });
	assert.equal(resolveBasemap({ catalog, selected: 'No such map' }).wanted, ESRI_HYBRID_NAME);

	let failures = withBasemapFailure({}, ESRI_HYBRID_NAME, 403);
	assert.deepEqual(resolveBasemap({ catalog, selected: null, failures }), { wanted: ESRI_HYBRID_NAME, active: OPENFREEMAP_DARK_NAME, usingFallback: true, followsDefault: true });
	assert.equal(withBasemapFailure(failures, ESRI_HYBRID_NAME, 500), failures);

	failures = withBasemapFailure(failures, OPENFREEMAP_DARK_NAME, 0);
	assert.equal(resolveBasemap({ catalog, selected: null, failures }).active, OPENSTREETMAP_NAME);
	failures = withBasemapFailure(withBasemapFailure(failures, OPENSTREETMAP_NAME, 0), CARTO_DARK_NAME, 403);
	assert.equal(resolveBasemap({ catalog, selected: null, failures }).active, ESRI_HYBRID_NAME);
});

test('maps are grouped by what they show and an empty selection means no choice', () => {
	const catalog = createBasemapCatalog({ cartoApiKey: 'abcdefgh' });
	const categories = catalog.listed.map(item => item.category);
	assert.deepEqual([...new Set(categories)], BASEMAP_CATEGORIES);
	assert.deepEqual(categories, [...categories].sort((a, b) => BASEMAP_CATEGORIES.indexOf(a) - BASEMAP_CATEGORIES.indexOf(b)));
	assert.deepEqual(catalog.listed.filter(item => item.isDefault).map(item => item.name), [OPENFREEMAP_DARK_NAME]);

	assert.equal(normalizeBasemapSelection(''), null);
	assert.equal(normalizeBasemapSelection(undefined), null);
	assert.equal(normalizeBasemapSelection(OPENSTREETMAP_NAME), OPENSTREETMAP_NAME);
});

test('a client that keeps tiles stores nothing it may not keep: such maps are online only', () => {
	const options = { esriApiKey: 'abcdefgh', maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' };
	assert.ok(createBasemapCatalog(options).byName(ESRI_HYBRID_NAME));

	const cached = createBasemapCatalog({ ...options, cachesTiles: true });
	assert.deepEqual([cached.byName(ESRI_HYBRID_NAME).onlineOnly, cached.byName(ESRI_HYBRID_NAME).offline], [true, false]);
	assert.deepEqual([cached.byName(CARTO_DARK_NAME).onlineOnly, cached.byName(CARTO_DARK_NAME).offline], [true, false]);
	assert.deepEqual([cached.byName(MAPTILER_HYBRID_NAME).onlineOnly, cached.byName(MAPTILER_HYBRID_NAME).offline], [true, false]);
	assert.equal(cached.byName(OPENSTREETMAP_NAME).onlineOnly, false);
	assert.deepEqual(cached.fallbackChain, [OPENFREEMAP_DARK_NAME, OPENSTREETMAP_NAME, MAPTILER_HYBRID_NAME, CARTO_DARK_NAME]);
	assert.ok(createBasemapCatalog(options).basemaps.every(basemap => !basemap.onlineOnly));
	assert.ok(cached.byName(MAPTILER_HYBRID_NAME));
});

test('a failed map is explained by the status of the request that failed', () => {
	assert.equal(basemapFailureReason(403), 'denied');
	assert.equal(basemapFailureReason(498), 'denied');
	assert.equal(basemapFailureReason(429), 'limit');
	assert.equal(basemapFailureReason(503), 'server');
	assert.equal(basemapFailureReason(0), 'network');
	assert.equal(basemapFailureReason(404), 'unknown');
	assert.equal(basemapFailureReason(undefined), 'unknown');
	assert.equal(basemapFailureReason(undefined, { requiresKey: true }), 'keyRejected');
	assert.equal(basemapFailureReason(0, { requiresKey: true }), 'network');
	assert.equal(basemapFailureReason(404, { requiresKey: true }), 'unknown');
});

test('a map forbidden where the visitor is stays listed, and says so instead of blaming the key', () => {
	const forbidden = forbiddenBasemaps(['BY']);
	const catalog = createBasemapCatalog({ esriApiKey: null, maptilerApiKey: 'abcdefgh', forbidden });
	assert.equal(catalog.isMissingKey(ESRI_HYBRID_NAME), false);
	assert.equal(catalog.listed.find(({ name }) => name === ESRI_HYBRID_NAME).disabled, false);

	assert.deepEqual(forbidden, [ESRI_HYBRID_NAME]);
	assert.equal(catalog.defaultName, ESRI_HYBRID_NAME);
	assert.deepEqual(catalog.basemaps.filter(basemap => basemap.forbidden).map(({ name }) => name), forbidden);
	assert.equal(basemapFailureKey(catalog, ESRI_HYBRID_NAME, FORBIDDEN_STATUS), 'basemap:failure.country');
	assert.equal(isPublicKeyFailure(catalog, ESRI_HYBRID_NAME, FORBIDDEN_STATUS), false);
});

test('without knowing the country, maps with excluded ones are held back even with a key', () => {
	const catalog = createBasemapCatalog({ esriApiKey: 'abcdefgh', maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh', placeUnknown: true });

	for (const { name, forbiddenIn } of BASEMAPS) assert.equal(Boolean(catalog.byName(name)), !forbiddenIn, name);
	assert.ok(catalog.defaultName);
});

test('every order of preference has a map allowed in every country', () => {
	const maps = Object.values(MAP_PROVIDERS).flatMap(provider => Object.values(provider.maps));
	const everywhere = forbiddenBasemaps(maps.flatMap(map => map.forbiddenIn ?? []));

	for (const names of Object.values(BASEMAP_PRIORITY)) assert.ok(names.some(name => !everywhere.includes(name)));
});

test('a failed map is retried less and less often, up to a limit', () => {
	assert.ok(basemapRetryDelay(0) < basemapRetryDelay(1));
	assert.equal(basemapRetryDelay(20), basemapRetryDelay(30));
	assert.deepEqual(withoutBasemapFailure({ a: { status: 0 }, b: { status: 403 } }, 'a'), { b: { status: 403 } });
});

test('a replacement map is marked, not selected', () => {
	const view = { wanted: 'A', active: 'B', usingFallback: true, followsDefault: false };
	assert.deepEqual(basemapItemState('A', view, { A: {} }), { current: true, failed: true, shownInstead: false });
	assert.deepEqual(basemapItemState('B', view, { A: {} }), { current: false, failed: false, shownInstead: true });
});

test('own API keys are validated and replace the server ones', () => {
	assert.equal(sanitizeApiKey('  AAPTxy.12-3_4~ '), 'AAPTxy.12-3_4~');
	assert.equal(sanitizeApiKey('short'), null);
	assert.equal(sanitizeApiKey('has space in it'), null);
	assert.equal(sanitizeApiKey('key&token=evil1234'), null);
	assert.equal(sanitizeApiKey(42), null);

	assert.deepEqual(sanitizeCustomApiKeys({ esriApiKey: 'valid-key-1', maptilerApiKey: 'bad key', other: 'valid-key-2' }), { esriApiKey: 'valid-key-1' });
	assert.deepEqual(
		mergeApiKeys({ esriApiKey: 'server-esri', cartoApiKey: 'server-carto' }, { esriApiKey: 'my-own-key', maptilerApiKey: 'x' }),
		{ esriApiKey: 'my-own-key', cartoApiKey: 'server-carto', ownKeys: ['esriApiKey'] }
	);
	assert.deepEqual(mergeApiKeys(null, undefined), { ownKeys: [] });
});

test('a failure about an API key says whose key it was', () => {
	const catalog = createBasemapCatalog(mergeApiKeys({ esriApiKey: 'server-esri', cartoApiKey: 'server-carto' }, { esriApiKey: 'my-own-key' }));

	assert.equal(basemapFailureKey(catalog, ESRI_HYBRID_NAME, 403), 'basemap:failure.ownKey.denied');
	assert.equal(basemapFailureKey(catalog, CARTO_DARK_NAME, 429), 'basemap:failure.publicKey.limit');
	assert.equal(basemapFailureKey(catalog, CARTO_DARK_NAME, undefined), 'basemap:failure.publicKey.keyRejected');
	assert.equal(basemapFailureKey(catalog, CARTO_DARK_NAME, 503), 'basemap:failure.server');
	assert.equal(basemapFailureKey(catalog, OPENSTREETMAP_NAME, 403), 'basemap:failure.denied');

	assert.equal(isPublicKeyFailure(catalog, CARTO_DARK_NAME, 403), true);
	assert.equal(isPublicKeyFailure(catalog, CARTO_DARK_NAME, 0), false);
	assert.equal(isPublicKeyFailure(catalog, ESRI_HYBRID_NAME, 403), false);
	assert.equal(isPublicKeyFailure(catalog, OPENSTREETMAP_NAME, 403), false);
});
