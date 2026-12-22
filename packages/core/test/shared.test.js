import test from 'node:test';
import assert from 'node:assert/strict';
import { global, poland } from '../../../apps/web/config/sites.js';
import { appIdentityHeaders, normalizeCertSha1 } from '../src/app-identity.js';
import { APP_BASEMAP_PRIORITY, BASEMAP_DEFINITIONS, MAP_PROVIDERS, WEB_BASEMAP_PRIORITY } from '../src/basemap-config.js';
import { buildAndroidIntentUrl, isAndroid, isMapLink } from '../src/app-link.js';
import { BASEMAP_CATEGORIES, basemapFailureKey, basemapFailureReason, CARTO_DARK_NAME, createBasemapCatalog, ESRI_HYBRID_NAME, isPublicKeyFailure, MAPTILER_HYBRID_NAME, mergeApiKeys, normalizeBasemapSelection, OPENFREEMAP_NAME, OPENSTREETMAP_NAME, resolveBasemap, sanitizeApiKey, sanitizeCustomApiKeys, withBasemapFailure } from '../src/basemaps.js';
import { countByType, nodesInsertedSince, STATS_PERIOD_DAYS } from '../src/nodes.js';
import { SITES, toMaplibreView } from '../src/sites.js';
import { toastDuration } from '../src/toast.js';
import { parseAppVersion } from '../src/version.js';

test('basemap config: every map has a known provider, and only a cacheable one may be offered offline', () => {
	for (const definition of BASEMAP_DEFINITIONS) assert.ok(MAP_PROVIDERS[definition.provider], definition.name);
	for (const [id, provider] of Object.entries(MAP_PROVIDERS)) assert.ok(provider.permanentCache || !provider.offline, id);
	for (const name of [...WEB_BASEMAP_PRIORITY, ...APP_BASEMAP_PRIORITY]) assert.ok(BASEMAP_DEFINITIONS.some(definition => definition.name === name), name);
});

test('the offline mark follows the provider terms and only applies to a client that keeps tiles', () => {
	const keys = { maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' };
	const offline = createBasemapCatalog({ ...keys, cachesTiles: true }).listed.filter(item => item.offline).map(item => item.name);
	assert.deepEqual(offline, [OPENFREEMAP_NAME]);
	assert.ok(createBasemapCatalog(keys).listed.every(item => !item.offline));
});

test('basemap catalog without keys defaults to the keyless OpenStreetMap', () => {
	const catalog = createBasemapCatalog({});
	assert.equal(catalog.defaultName, OPENSTREETMAP_NAME);
	assert.deepEqual(catalog.fallbackChain, [OPENSTREETMAP_NAME, OPENFREEMAP_NAME]);
	assert.equal(catalog.byName(ESRI_HYBRID_NAME), undefined);
	assert.equal(catalog.isMissingKey(ESRI_HYBRID_NAME), true);
	assert.equal(catalog.isMissingKey(OPENSTREETMAP_NAME), false);
	assert.equal(catalog.isMissingKey('Unknown map'), false);

	const esri = catalog.listed.find(item => item.name === ESRI_HYBRID_NAME);
	assert.equal(esri.disabled, true);
	assert.deepEqual(catalog.listed.find(item => item.name === OPENFREEMAP_NAME), { name: OPENFREEMAP_NAME, group: 'vector', category: 'maps', offline: false, onlineOnly: false, disabled: false, isDefault: false });
});

test('the default is the first available map by priority: Esri, MapTiler Hybrid, CARTO Dark, OpenStreetMap, OpenFreeMap', () => {
	const all = createBasemapCatalog({ esriApiKey: ' abc ', maptilerApiKey: 'm&t', cartoApiKey: 'ct', maptilerHybridMapId: 'id', mapLanguage: 'pl' });
	assert.equal(all.defaultName, ESRI_HYBRID_NAME);
	assert.deepEqual(all.fallbackChain, [ESRI_HYBRID_NAME, MAPTILER_HYBRID_NAME, CARTO_DARK_NAME, OPENSTREETMAP_NAME, OPENFREEMAP_NAME]);
	assert.match(all.byName(ESRI_HYBRID_NAME).url, /language=pl&token=abc$/);
	assert.match(all.byName(MAPTILER_HYBRID_NAME).url, /maps\/id\/style\.json\?key=m%26t$/);

	assert.equal(createBasemapCatalog({ cartoApiKey: 'abcdefgh' }).defaultName, CARTO_DARK_NAME);
	assert.equal(createBasemapCatalog({ maptilerApiKey: 'abcdefgh' }).defaultName, MAPTILER_HYBRID_NAME);
});

test('the app defaults to the map it can save for use without a connection, with or without keys', () => {
	for (const keys of [{}, { esriApiKey: 'abcdefgh', maptilerApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' }]) {
		const catalog = createBasemapCatalog({ ...keys, cachesTiles: true });
		assert.equal(catalog.defaultName, OPENFREEMAP_NAME);
		assert.equal(catalog.byName(catalog.defaultName).offline, true);
		// Online-only maps come after all the maps that can be kept.
		const onlineOnly = catalog.fallbackChain.map(name => catalog.byName(name).onlineOnly);
		assert.deepEqual(onlineOnly, [...onlineOnly].sort((a, b) => a - b));
	}
});

test('maps are listed in the order of the priority list, the ones it does not name after them', () => {
	for (const [cachesTiles, priority] of [[false, WEB_BASEMAP_PRIORITY], [true, APP_BASEMAP_PRIORITY]]) {
		const { listed } = createBasemapCatalog({ cachesTiles });
		for (const category of BASEMAP_CATEGORIES) {
			const names = listed.filter(item => item.category === category).map(item => item.name);
			const defined = BASEMAP_DEFINITIONS.filter(definition => definition.category === category).map(definition => definition.name);
			assert.deepEqual(names, [...priority.filter(name => defined.includes(name)), ...defined.filter(name => !priority.includes(name))]);
		}
	}
});

test('a map that fails is replaced by the next one by priority', () => {
	const catalog = createBasemapCatalog({ esriApiKey: 'abcdefgh', cartoApiKey: 'abcdefgh' });
	assert.deepEqual(resolveBasemap({ catalog, selected: null }), { wanted: ESRI_HYBRID_NAME, active: ESRI_HYBRID_NAME, usingFallback: false, followsDefault: true });
	assert.deepEqual(resolveBasemap({ catalog, selected: ESRI_HYBRID_NAME }), { wanted: ESRI_HYBRID_NAME, active: ESRI_HYBRID_NAME, usingFallback: false, followsDefault: false });
	assert.equal(resolveBasemap({ catalog, selected: 'No such map' }).wanted, ESRI_HYBRID_NAME);

	let failures = withBasemapFailure({}, ESRI_HYBRID_NAME, 403);
	assert.deepEqual(resolveBasemap({ catalog, selected: null, failures }), { wanted: ESRI_HYBRID_NAME, active: CARTO_DARK_NAME, usingFallback: true, followsDefault: true });
	assert.equal(withBasemapFailure(failures, ESRI_HYBRID_NAME, 500), failures);

	failures = withBasemapFailure(failures, CARTO_DARK_NAME, 403);
	assert.equal(resolveBasemap({ catalog, selected: null, failures }).active, OPENSTREETMAP_NAME);
	failures = withBasemapFailure(withBasemapFailure(failures, OPENSTREETMAP_NAME, 0), OPENFREEMAP_NAME, 0);
	assert.equal(resolveBasemap({ catalog, selected: null, failures }).active, ESRI_HYBRID_NAME);
});

test('maps are grouped by what they show and an empty selection means no choice', () => {
	const catalog = createBasemapCatalog({ cartoApiKey: 'abcdefgh' });
	const categories = catalog.listed.map(item => item.category);
	assert.deepEqual([...new Set(categories)], BASEMAP_CATEGORIES);
	assert.deepEqual(categories, [...categories].sort((a, b) => BASEMAP_CATEGORIES.indexOf(a) - BASEMAP_CATEGORIES.indexOf(b)));
	assert.deepEqual(catalog.listed.filter(item => item.isDefault).map(item => item.name), [CARTO_DARK_NAME]);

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
	assert.equal(cached.byName(MAPTILER_HYBRID_NAME).onlineOnly, false);
	assert.deepEqual(cached.fallbackChain, [OPENFREEMAP_NAME, MAPTILER_HYBRID_NAME, OPENSTREETMAP_NAME, CARTO_DARK_NAME]);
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

test('a toast stays longer the more text it has', () => {
	assert.equal(toastDuration('Saved'), 3000);
	assert.ok(toastDuration('x'.repeat(60)) > toastDuration('x'.repeat(30)));
	assert.equal(toastDuration('<b>ab</b>'), toastDuration('ab'));
	assert.equal(toastDuration('x'.repeat(5000)), 15000);
	assert.equal(toastDuration(undefined), 3000);
});

test('app identity headers carry the package and the signing certificate', () => {
	const sha1 = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD';
	assert.equal(normalizeCertSha1(sha1), 'aabbccddeeff00112233445566778899aabbccdd');
	assert.equal(normalizeCertSha1('aabbccddeeff00112233445566778899aabbccdd'), 'aabbccddeeff00112233445566778899aabbccdd');
	assert.equal(normalizeCertSha1('AA:BB'), null);
	assert.equal(normalizeCertSha1(''), null);

	const ids = { androidPackage: 'com.example.app', androidCertSha1: sha1, iosBundleId: 'com.example.ios' };
	assert.deepEqual(appIdentityHeaders({ platform: 'android', ...ids }), { 'X-Android-Package': 'com.example.app', 'X-Android-Cert': 'aabbccddeeff00112233445566778899aabbccdd' });
	assert.deepEqual(appIdentityHeaders({ platform: 'android', ...ids, androidCertSha1: null }), {});
	assert.deepEqual(appIdentityHeaders({ platform: 'ios', ...ids }), { 'X-Ios-Bundle-Identifier': 'com.example.ios' });
	assert.deepEqual(appIdentityHeaders({ platform: 'web', ...ids }), {});
});

test('the app is offered for shared map links on Android', () => {
	const key = 'a'.repeat(64);
	assert.equal(isAndroid('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130'), true);
	assert.equal(isAndroid('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), false);
	assert.equal(isMapLink(`?node=${key}`), true);
	assert.equal(isMapLink('?lat=50.1&lon=19.9&zoom=9'), true);
	assert.equal(isMapLink(''), false);
	assert.equal(isMapLink('?node=short'), false);

	assert.equal(
		buildAndroidIntentUrl({ host: 'mapa.meshcorepolska.org', pathname: '/en/', search: `?node=${key}`, fallbackUrl: 'https://github.com/x/y/releases' }),
		`intent://mapa.meshcorepolska.org/en/?node=${key}#Intent;scheme=https;package=com.sefinek.meshcoremap;S.browser_fallback_url=https%3A%2F%2Fgithub.com%2Fx%2Fy%2Freleases;end`
	);
	assert.ok(!buildAndroidIntentUrl({ host: 'h', pathname: '/', search: '?a=1#frag' }).includes('frag'));
});

test('the version carries its release date as build metadata', () => {
	assert.deepEqual(parseAppVersion('0.13.0+20261116'), { version: '0.13.0', date: '2026-11-16' });
	assert.deepEqual(parseAppVersion('0.13.0'), { version: '0.13.0', date: null });
	assert.deepEqual(parseAppVersion('1.2.3+20261399'), { version: '1.2.3', date: null });
	assert.deepEqual(parseAppVersion('1.2.3+abc'), { version: '1.2.3', date: null });
	assert.deepEqual(parseAppVersion(undefined), { version: '', date: null });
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

test('a site defines its default view and the server config reuses it', () => {
	assert.deepEqual(toMaplibreView(SITES.pl.defaultView), { center: [19.325, 52.1537], zoom: 6 });

	assert.deepEqual(poland.defaultView, SITES.pl.defaultView);
	assert.equal(global.brandNameHtml, SITES.all.brandName);
	assert.equal(poland.brandNameHtml, 'MeshCore <strong>Polska</strong>');
});

test('statistics helpers count nodes by type and by insert date', () => {
	const now = Date.now();
	const node = (type, daysAgo) => ({ type, insertDate: new Date(now - daysAgo * 86400000) });
	const nodes = [node(1, 0.5), node(2, 3), node(2, 20), node(3, 40), node(4, 1)];

	assert.deepEqual(countByType(nodes), { clients: 1, repeaters: 2, roomServers: 1 });
	assert.equal(nodesInsertedSince(nodes, STATS_PERIOD_DAYS['24h'], now).length, 1);
	assert.equal(nodesInsertedSince(nodes, STATS_PERIOD_DAYS['7d'], now).length, 3);
	assert.equal(nodesInsertedSince(nodes, STATS_PERIOD_DAYS['30d'], now).length, 4);
});
