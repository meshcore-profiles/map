import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoverageQuery, buildMeasureQuery, buildTerrainQuery, parseMapLink } from '../src/links.js';

test('parseMapLink: a node by its key or a view, the rest is ignored', () => {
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

test('shared links: what the tools put into an address is read back', () => {
	const a = { lat: 50.1, lng: 19.1 };
	const b = { lat: 50.2, lng: 19.2 };
	const read = query => parseMapLink(`https://map.meshcoreprofiles.com/?${query}`);

	assert.deepEqual(read(buildMeasureQuery([a, b])), { measure: [a, b] });
	assert.deepEqual(read(buildTerrainQuery([a, b], ['7', '0'])), { terrain: { a, b, heightA: 7, heightB: 0 } });

	const form = { txHeight: '7', rxHeight: '2', freq: '869.618', resolution: 'high', margin: '7', erp: '27', sf: '8', bw: '62.5' };
	assert.deepEqual(read(buildCoverageQuery(a, form)), { coverage: { origin: a, form } });
	assert.deepEqual(read('coverage=50.1,19.1,,x'), { coverage: { origin: a, form: {} } });
	assert.equal(read('terrain=50.1,19.1,7'), null);
	assert.equal(read('measure=999,0;abc'), null);
});

test('shared links: filters, the nodes of a profile and a view can come together', () => {
	const key = 'c'.repeat(64);
	const link = parseMapLink(`https://x.test/?lat=50&lon=19&types=2&region=pl&nodes=${key},bad&profile=Ala`);

	assert.deepEqual(link.view, { lat: 50, lon: 19, zoom: null });
	assert.deepEqual([link.filters.nodeFilter, link.filters.region], [['2'], 'pl']);
	assert.deepEqual(link.preview, { keys: [key], owner: 'Ala' });
});
