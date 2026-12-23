import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaceSearch, isPlaceQuery } from '../src/places.js';

const feature = (properties, coordinates = [19.95, 49.29]) => ({ properties, geometry: { coordinates } });
const TOWN = { name: 'Zakopane', county: 'powiat tatrzański', country: 'Polska', type: 'city', osm_key: 'place', extent: [19.9, 49.33, 20.04, 49.21] };

const setup = (features, { language = 'pl', status = 200 } = {}) => {
	const urls = [];
	const search = createPlaceSearch({
		language,
		fetchImpl: async url => {
			urls.push(new URL(url));
			return { ok: status === 200, status, json: async () => ({ features }) };
		},
	});

	return { search, urls };
};

test('isPlaceQuery: names only, no coordinates, keys or single letters', () => {
	assert.ok(isPlaceQuery('Zakopane'));
	assert.ok(isPlaceQuery('Dworcowa 5'));
	assert.ok(!isPlaceQuery(' Pi '));
	assert.ok(!isPlaceQuery('52.1, 21.2'));
	assert.ok(!isPlaceQuery('bf83e1a0'));
	assert.ok(!isPlaceQuery('3dae'));
	assert.ok(isPlaceQuery('Bad'));
});

test('isPlaceQuery: coordinates on the way and links stay here, names with a number do not', () => {
	for (const text of ['52.2297', '52.2297, ', '-33.86', 'N 52.1', '52°13\'', 'https://maps.app.goo.gl/abc', 'meshcore://contact/add?name=Jan']) assert.ok(!isPlaceQuery(text), text);
	for (const text of ['3 Maja', 'News', 'Essen', 'Piła 5']) assert.ok(isPlaceQuery(text), text);
});

test('a place found twice is listed once, with where it is and what to show', async () => {
	const { search } = setup([feature(TOWN), feature({ ...TOWN, osm_key: 'boundary' }), feature({ name: 'Rysy', osm_key: 'natural', extent: [1, 2, 3, 0] })]);
	const [town, peak, ...rest] = await search('zakopane');

	assert.equal(rest.length, 0);
	assert.deepEqual(town, { name: 'Zakopane', area: 'powiat tatrzański, Polska', lat: 49.29, lng: 19.95, bounds: [19.9, 49.21, 20.04, 49.33], zoom: 12 });
	assert.equal(peak.bounds, null);
});

test('an address without a name is called by its street', async () => {
	const { search } = setup([feature({ street: 'Dworcowa', housenumber: '5', city: 'Piła', type: 'house' }), feature({ postcode: '64-920' })]);
	const places = await search('dworcowa 5');

	assert.deepEqual(places.map(({ name, area, zoom }) => [name, area, zoom]), [['Dworcowa 5', 'Piła', 18]]);
});

test('the request carries the surroundings and only a language Photon knows, and is not repeated', async () => {
	const polish = setup([]);
	await polish.search(' Piła ', { near: { lat: 53.1512, lng: 16.7378, zoom: 15.4 } });
	await polish.search('Piła', { near: { lat: 53.1599, lng: 16.7401, zoom: 14 } });
	assert.equal(polish.urls.length, 1);
	assert.deepEqual(Object.fromEntries(polish.urls[0].searchParams), { q: 'Piła', limit: '6', lat: '53.2', lon: '16.7', zoom: '12' });

	const english = setup([], { language: 'en' });
	await english.search('Piła');
	assert.equal(english.urls[0].searchParams.get('lang'), 'en');
});

test('a refused request is an error and is tried again', async () => {
	const { search, urls } = setup([], { status: 429 });

	await assert.rejects(search('Piła'), /429/);
	await assert.rejects(search('Piła'), /429/);
	assert.equal(urls.length, 2);
});
