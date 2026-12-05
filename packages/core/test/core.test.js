import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineDistance, destinationPoint, parseLatLng, formatDistance, curvatureDrop } from '../src/geo.js';
import { escapeHtml, truncateKey, formatBytes, resolveNodeByQuery, getNameIconLabel, clientIconSvg, clientIconFontSize, CLIENT_ICON } from '../src/node-utils.js';
import { radioValue, createRadioMatcher, updateRadioSelection } from '../src/radio-filter-utils.js';
import { pack, unpack, unpackMultiple } from 'msgpackr';
import { createDefaultFilters, collectFilteredNodes, formatCoords, parseDay, decodeNodesAsync, prepareNodes, prepareNodesAsync, searchNodes, timeAgoParts } from '../src/nodes.js';
import { getColourForName } from '../src/node-utils.js';
import { findPreset } from '../src/presets.js';
import { createI18n, pluralCategory } from '../src/i18n.js';
import { regionForLocale } from '../src/sites.js';
import { parseMapLink } from '../src/links.js';
import { sampleLine, analyzeLineOfSight } from '../src/los.js';
import { buildCoverageGrid, buildRayPoints, computeCoverage, computeLinkBudgetRangeM, computeSamplesPerRay, GRID_SHADES } from '../src/coverage.js';
import { createElevationProvider, fetchElevationsChunked } from '../src/elevation-providers.js';
import { buildFilterParams, parseSharedFilters } from '../src/filter-share.js';

test('haversineDistance: Warszawa - Krakow ok. 252 km', () => {
	const d = haversineDistance({ lat: 52.2297, lng: 21.0122 }, { lat: 50.0647, lng: 19.945 });
	assert.ok(Math.abs(d - 252000) < 3000);
});

test('destinationPoint jest odwrotnoscia haversineDistance', () => {
	const origin = { lat: 52, lng: 21 };
	const dest = destinationPoint(origin, 90, 10000);
	assert.ok(Math.abs(haversineDistance(origin, dest) - 10000) < 1);
});

test('parseLatLng', () => {
	assert.deepEqual(parseLatLng(' 52.1 , 21.2 '), { lat: 52.1, lng: 21.2 });
	assert.equal(parseLatLng('91, 10'), null);
	assert.equal(parseLatLng('abc'), null);
});

test('formatDistance / curvatureDrop', () => {
	assert.equal(formatDistance(999.6), '1000 m');
	assert.equal(formatDistance(1500), '1.50 km');
	assert.equal(curvatureDrop(0, 1000), 0);
});

test('node-utils', () => {
	assert.equal(escapeHtml('<a href="x">&\'</a>'), '&#60;a href=&#34;x&#34;&#62;&#38;&#39;&#60;/a&#62;');
	assert.equal(truncateKey('0123456789abcdefghij0123456789', 4), '0123...6789');
	assert.equal(formatBytes(1536), '1.5 KB');
	assert.equal(getNameIconLabel('Foo Bar'), 'FB');
	assert.equal(getNameIconLabel('🛰 Sat'), '🛰S');
	assert.equal(getNameIconLabel('𝗠esh'), '𝗠');
	assert.equal(getNameIconLabel('   '), '');
	assert.match(clientIconSvg('🛰', 'red'), /<text[^>]*>🛰<\/text>/u);
	assert.ok(!clientIconSvg('<', 'red').includes('><</text>'));
	assert.equal(clientIconFontSize('🐱'), CLIENT_ICON.emojiFontSize);
	assert.equal(clientIconFontSize('FB'), CLIENT_ICON.fontSize);
	const nodes = [{ adv_name: 'Alpha', public_key: 'ab12' }, { adv_name: 'Beta', public_key: 'cd34' }];
	assert.equal(resolveNodeByQuery('CD', nodes), nodes[1]);
	// An exact name wins over the start of a key, which wins over a part of a name, wherever each of them stands in the list.
	const ranked = [{ adv_name: 'my ab node', public_key: '0001' }, { adv_name: 'Other', public_key: 'ab02' }, { adv_name: 'AB', public_key: '0003' }];
	assert.equal(resolveNodeByQuery(' ab ', ranked), ranked[2]);
	assert.equal(resolveNodeByQuery('ab', ranked.slice(0, 2)), ranked[1]);
	assert.equal(resolveNodeByQuery('ab', ranked.slice(0, 1)), ranked[0]);
	assert.equal(resolveNodeByQuery('zz', ranked), null);
	assert.equal(resolveNodeByQuery('', nodes), null);
});

test('radio filters', () => {
	assert.equal(radioValue({ freq: 869.618 }, 'freq'), '869');
	assert.equal(radioValue({}, 'sf'), 'unknown');
	const match = createRadioMatcher({ freq: ['869'], sf: null, cr: null, bw: null });
	assert.equal(match({ freq: '869' }), true);
	assert.equal(match({ freq: '868' }), false);
	assert.equal(updateRadioSelection(['a'], new Set(['a', 'b']), 'b', true), null);
});

test('filter-share round trip', () => {
	const state = { nodeFilter: ['1', '2'], radioFilters: { freq: ['869'], sf: null, cr: null, bw: null }, fromDate: '2026-01-02', fromInsertDate: '', clusteringZoom: 12, region: 'all' };
	const params = Object.fromEntries(buildFilterParams(state, { includeRegion: true }));
	const parsed = parseSharedFilters(params);
	assert.deepEqual(parsed.nodeFilter, ['1', '2']);
	assert.deepEqual(parsed.radioFilters, { freq: ['869'] });
	assert.equal(parsed.fromDate, '2026-01-02');
	assert.equal(parsed.clusteringZoom, 12);
	assert.equal(parsed.region, 'all');
});

test('analyzeLineOfSight: plaski teren jest wolny, wzgorze blokuje', () => {
	const a = { lat: 52, lng: 21 };
	const b = { lat: 52, lng: 21.1 };
	const samplePoints = sampleLine(a, b, 11);
	const flat = new Array(11).fill(100);
	const clear = analyzeLineOfSight({ pointA: a, samplePoints, elevations: flat, heightA: 10, heightB: 10 });
	assert.equal(clear.obstructed, false);
	assert.ok(clear.worstClearance > 0);

	const hill = [...flat];
	hill[5] = 400;
	const blocked = analyzeLineOfSight({ pointA: a, samplePoints, elevations: hill, heightA: 10, heightB: 10 });
	assert.equal(blocked.obstructed, true);
	assert.ok(blocked.worstClearance < 0);
});

test('computeCoverage: plaski teren ogranicza tylko budzet lacza', () => {
	const origin = { lat: 52, lng: 21 };
	const bearings = 8;
	const searchRangeM = 10000;
	const samplesPerRay = computeSamplesPerRay(searchRangeM, bearings);
	const points = buildRayPoints(origin, bearings, samplesPerRay, searchRangeM);
	assert.equal(points.length, bearings * samplesPerRay);

	const elevations = new Array(points.length + 1).fill(100);
	const rays = computeCoverage({ origin, elevations, bearings, samplesPerRay, searchRangeM, txHeight: 20, rxHeight: 2, freqMHz: 869, margin: 0, linkBudgetRangeM: 6000 });
	assert.equal(rays.length, bearings);
	for (const r of rays) assert.equal(r.opticalRange, 6000);
});

test('computeLinkBudgetRangeM rosnie z mocą i maleje z SF', () => {
	assert.ok(computeLinkBudgetRangeM(22, 869, 9, 250) > computeLinkBudgetRangeM(14, 869, 9, 250));
	assert.ok(computeLinkBudgetRangeM(22, 869, 12, 250) > computeLinkBudgetRangeM(22, 869, 7, 250));
});

test('createElevationProvider: odrzuca niepelne dane', async () => {
	const provider = createElevationProvider({
		getSefinekApi: () => 'http://x',
		pack: v => v,
		unpack: () => ({ results: [{ elevation: 1 }, { elevation: null }] }),
		fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }),
	});
	await assert.rejects(() => provider.fetch([{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }]), /incomplete/);
});

test('fetchElevationsChunked dzieli na paczki', async () => {
	const calls = [];
	const fetch = async pts => {
		calls.push(pts.length);
		return pts.map((_, i) => i);
	};
	const out = await fetchElevationsChunked({ maxBatchSize: 2, fetch }, [1, 2, 3, 4, 5]);
	assert.deepEqual(calls, [2, 2, 1]);
	assert.equal(out.length, 5);
});

test('fetchElevationsChunked przekazuje sygnal i konczy po anulowaniu', async () => {
	const controller = new AbortController();
	const signals = [];
	const fetch = async (points, signal) => {
		signals.push(signal);
		controller.abort();
		return points;
	};

	await assert.rejects(() => fetchElevationsChunked({ maxBatchSize: 1, fetch }, [1, 2], undefined, controller.signal), /canceled/);
	assert.deepEqual(signals.map(signal => signal.aborted), [true]);
});

test('getColourForName: kolor wynika z nazwy i nie zmienia sie miedzy wersjami', () => {
	assert.deepEqual(['', 'a', 'Repeater 🛰', 'Zażółć gęślą', 'Node 12345'].map(name => getColourForName(name)), [61, 340, 10, 212, 118].map(hue => `hsl(${hue}deg, 60%, 50%)`));
});

test('searchNodes: klucz publiczny mozna wpisac wielkimi literami', () => {
	assert.equal(searchNodes([{ adv_name: 'X', public_key: 'abcdef' }], 'ABCD').length, 1);
});

test('parseDay i findPreset', () => {
	assert.equal(parseDay('2026-01-02'), Date.parse('2026-01-02'));
	assert.ok(Number.isNaN(parseDay('2026-1-2')));

	const presets = [{ name: 'EU', params: { freq: 869.618, sf: 8, bw: 62.5, cr: 8 } }];
	assert.equal(findPreset(presets, { freq: 869.618, sf: 8, bw: 62.5, cr: 5 })?.name, 'EU');
	assert.equal(findPreset(presets, { freq: 869.618, sf: 9, bw: 62.5 }), undefined);
});

test('prepareNodesAsync: ten sam wynik co prepareNodes i oddaje watek co chunk', async () => {
	const now = Date.parse('2026-11-15T12:00:00Z');
	const make = () => Array.from({ length: 5 }, (_, i) => ({ pk: new Uint8Array([i, 1]), t: 1 + (i % 2), n: `N${i}`, la: new Date(now).toISOString(), id: new Date(now).toISOString(), ud: new Date(now).toISOString(), p: {}, s: 'u-auto', lat: 50 + i, lon: 19 }));
	let turns = 0;
	const asyncResult = await prepareNodesAsync(make(), { now, chunkSize: 2, yieldTurn: async () => { turns++; } });
	const syncResult = prepareNodes(make(), now);

	assert.equal(turns, 2);
	assert.deepEqual(asyncResult.nodes.map(n => n.public_key), syncResult.nodes.map(n => n.public_key));
	assert.deepEqual(Object.keys(asyncResult.byType), Object.keys(syncResult.byType));
});

test('decodeNodesAsync: the same result as unpacking whole, in slices, and a cut off set is refused', async () => {
	const now = Date.parse('2026-11-15T12:00:00Z');
	const iso = new Date(now).toISOString();
	const raw = Array.from({ length: 200 }, (_, i) => ({ pk: new Uint8Array([i, 1]), t: 1 + (i % 2), n: `N${i}`, la: iso, id: iso, ud: iso, p: {}, s: 'u-auto', lat: 50, lon: 19 }));
	const bytes = pack(raw);
	let turns = 0;
	const options = { unpackMultiple, now, sliceMs: 0, yieldTurn: async () => { turns++; } };

	const result = await decodeNodesAsync(bytes, options);
	assert.deepEqual(result.nodes, prepareNodes(unpack(bytes), now).nodes);
	assert.equal(turns, 3);
	assert.deepEqual((await decodeNodesAsync(pack([]), options)).nodes, []);
	await assert.rejects(decodeNodesAsync(bytes.subarray(0, bytes.length - 10), options));
	await assert.rejects(decodeNodesAsync(Buffer.from('<html>'), options));
});

test('prepareNodes: equal radio settings are shared, the received nodes are left alone', () => {
	const raw = () => ({ pk: new Uint8Array([1]), t: 1, n: 'A', la: new Date(0), id: new Date(0), ud: null, p: { freq: 869.618, sf: 8, cr: 5, bw: 62.5 }, s: 'm', lat: 52.12345678, lon: 21 });
	const received = [raw(), raw()];
	const { nodes: [first, second] } = prepareNodes(received, 0);

	assert.equal(first.radio, second.radio);
	assert.equal(first.params, second.params);
	assert.deepEqual(received[0], raw());
	assert.equal(formatCoords(first), '52.123457, 21');
});

test('prepareNodes: inflate, status, indeksy', () => {
	const now = Date.parse('2026-11-15T12:00:00Z');
	const day = 86400000;
	const iso = offsetDays => new Date(now - offsetDays * day).toISOString();
	const raw = [
		{ pk: new Uint8Array([1, 255]), t: 2, n: 'Repeater A', la: iso(0), id: iso(30), ud: iso(1), p: { freq: 869.618, sf: 8, cr: 5, bw: 62.5 }, s: 'u-auto', lat: 52.1, lon: 21.2 },
		{ pk: new Uint8Array([2, 0]), t: 1, n: 'Klient', la: iso(0), id: iso(3), ud: iso(12), p: {}, s: 'u-auto', lat: 50, lon: 19 },
		{ pk: new Uint8Array([3, 0]), t: 2, n: 'Reczny', la: iso(0), id: iso(3), ud: null, p: {}, s: 'm', lat: 51, lon: 20 },
	];
	const { nodes, byType, radioOptions } = prepareNodes(raw, now);
	assert.equal(nodes[0].public_key, '01ff');
	assert.equal(nodes[0].status, 'recent');
	assert.equal(nodes[1].status, 'old');
	assert.equal(nodes[2].status, 'none');
	assert.equal(byType[2].length, 2);
	assert.ok(radioOptions.freq.has('869') && radioOptions.freq.has('unknown'));

	const filters = createDefaultFilters();
	assert.equal(collectFilteredNodes(filters, byType).length, 3);
	assert.equal(collectFilteredNodes({ ...filters, nodeFilter: ['1'] }, byType).length, 1);
	assert.equal(collectFilteredNodes({ ...filters, radioFilters: { ...filters.radioFilters, freq: ['869'] } }, byType).length, 1);
	assert.equal(collectFilteredNodes({ ...filters, fromInsertDate: iso(10).slice(0, 10) }, byType).length, 2);
	assert.deepEqual(searchNodes(nodes, 'rep').map(n => n.adv_name), ['Repeater A', 'Reczny'].filter(n => n.toLowerCase().includes('rep')));
});

test('buildCoverageGrid: komorki tylko w zasiegu, ciemniejsze blizej nadajnika, symetria polnoc-poludnie', () => {
	const rayResults = Array.from({ length: 36 }, (_, i) => ({ bearingDeg: i * 10, opticalRange: 1000, fresnelRange: 1000 }));
	const { cells, items } = buildCoverageGrid({ rayResults, capM: 1000, linkBudgetRangeM: 1000, cellTargetM: 100 });

	assert.equal(cells, 20);
	assert.ok(items.length > 0 && items.every(item => item.level >= 0 && item.level < GRID_SHADES.length));
	assert.ok(!items.some(item => item.px === 0 && item.py === 0), 'naroze poza zasiegiem');

	const levelAt = (px, py) => items.find(item => item.px === px && item.py === py)?.level;
	assert.ok(levelAt(10, 10) > levelAt(10, 1), 'blisko srodka ciemniej niz przy krawedzi');
	assert.equal(levelAt(10, 1), levelAt(10, 18));

	const blocked = rayResults.map(ray => ({ ...ray, opticalRange: 0, fresnelRange: 0 }));
	assert.equal(buildCoverageGrid({ rayResults: blocked, capM: 1000, linkBudgetRangeM: 1000, cellTargetM: 100 }).items.length, 0);
});

test('parseMapLink: wezel po kluczu albo widok, reszta ignorowana', () => {
	const key = 'abababababababababababababababababababababababababababababababab';
	assert.deepEqual(parseMapLink(`https://map.meshcoreprofiles.com/?node=${key.toUpperCase()}`), { node: key });
	assert.deepEqual(parseMapLink(`meshcoremap://open?x=1&node=${key}#top`), { node: key });
	assert.deepEqual(parseMapLink('https://x.test/?lat=52.1&lon=21.2&zoom=12'), { view: { lat: 52.1, lon: 21.2, zoom: 12 } });
	assert.deepEqual(parseMapLink('https://x.test/?lat=52.1&lon=21.2'), { view: { lat: 52.1, lon: 21.2, zoom: null } });
	assert.equal(parseMapLink('https://x.test/?node=zzz'), null);
	assert.equal(parseMapLink('https://x.test/?lat=95&lon=21'), null);
	assert.equal(parseMapLink('https://x.test/'), null);
	assert.equal(parseMapLink(undefined), null);
});

test('regionForLocale: region telefonu wybiera zakres mapy jak host wybiera strone', () => {
	const cases = { 'pl-PL': 'pl', 'en-PL': 'pl', pl_PL: 'pl', pl: 'pl', 'pl-Latn-PL': 'pl', 'en-US': 'all', 'pl-DE': 'all', en: 'all', 'de-DE': 'all', 'en-u-ca-gregory': 'all', 'pl-u-ca-gregory': 'pl', '': 'all' };
	for (const [tag, expected] of Object.entries(cases)) assert.equal(regionForLocale(tag), expected, tag);
	assert.equal(regionForLocale(undefined), 'all');
});

test('searchNodes: kolejnosc alfabetyczna, limit i dopasowanie po kluczu jak przy pelnym sortowaniu', () => {
	const names = ['delta', 'Alfa', 'charlie', 'bravo', 'alfa', 'echo', 'Alfa'];
	const nodes = names.map((adv_name, i) => ({ adv_name, public_key: `${i}`.repeat(64) }));
	const reference = (query, limit) => nodes
		.filter(n => n.adv_name.toLowerCase().includes(query.toLowerCase()) || n.public_key.startsWith(query))
		.sort((a, b) => a.adv_name.localeCompare(b.adv_name))
		.slice(0, limit);

	for (const [query, limit] of [['a', 3], ['a', 20], ['ALFA', 2], ['e', 1], ['3', 5], ['zzz', 5]]) {
		assert.deepEqual(searchNodes(nodes, query, limit), reference(query, limit), `${query}/${limit}`);
	}

	assert.deepEqual(searchNodes(nodes, '', 5), []);
});

test('timeAgoParts i createI18n', () => {
	assert.deepEqual(timeAgoParts(0, 90 * 1000), { count: 1, unit: 'minute' });
	assert.equal(timeAgoParts(1000, 1500), null);

	const bundle = { common: { days_one: '{{count}} dzien', days_few: '{{count}} dni (few)', days_many: '{{count}} dni', days_other: '{{count}} dnia', hello: 'Czesc {{name}}', plain: 'Razem: {{count}}' }, map: { a: { b: 'x' } } };
	const { t } = createI18n({ getBundle: () => bundle, getLanguage: () => 'pl' });
	assert.equal(t('hello', { name: 'Ala' }), 'Czesc Ala');
	assert.equal(t('map:a.b'), 'x');
	assert.equal(t('map:missing'), 'map:missing');
	assert.deepEqual([1, 2, 5, 12, 22, 1.5].map(count => t('days', { count })), ['1 dzien', '2 dni (few)', '5 dni', '12 dni', '22 dni (few)', '1.5 dnia']);
	assert.equal(t('plain', { count: 3 }), 'Razem: 3');
	assert.deepEqual([0, 1, 2].map(count => pluralCategory('en', count)), ['other', 'one', 'other']);
});
