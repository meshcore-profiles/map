import test from 'node:test';
import assert from 'node:assert/strict';
import { curvatureDrop, destinationPoint, formatDistance, haversineDistance, parseCoordinates, parseLatLng } from '../src/geo.js';

test('haversineDistance: Warsaw - Krakow is about 252 km', () => {
	const d = haversineDistance({ lat: 52.2297, lng: 21.0122 }, { lat: 50.0647, lng: 19.945 });
	assert.ok(Math.abs(d - 252000) < 3000);
});

test('destinationPoint is the inverse of haversineDistance', () => {
	const origin = { lat: 52, lng: 21 };
	const dest = destinationPoint(origin, 90, 10000);
	assert.ok(Math.abs(haversineDistance(origin, dest) - 10000) < 1);
});

test('parseLatLng', () => {
	assert.deepEqual(parseLatLng(' 52.1 , 21.2 '), { lat: 52.1, lng: 21.2 });
	assert.equal(parseLatLng('91, 10'), null);
	assert.equal(parseLatLng('abc'), null);
});

test('parseCoordinates: the formats people paste', () => {
	const near = (text, lat, lng) => {
		const point = parseCoordinates(text);
		assert.ok(point && Math.abs(point.lat - lat) < 1e-4 && Math.abs(point.lng - lng) < 1e-4, `${text}: ${JSON.stringify(point)}`);
	};

	near(' 53.1512, 16.7378 ', 53.1512, 16.7378);
	near('53.1512 16.7378', 53.1512, 16.7378);
	near('-33.5; 151.2', -33.5, 151.2);
	near('53,1512 16,7378', 53.1512, 16.7378);
	near('48°08\'55"N 17°06\'28"E', 48.1486, 17.1078);
	near('48°08′55″N, 17°06′28″E', 48.1486, 17.1078);
	near('N 53.1512 E 16.7378', 53.1512, 16.7378);
	near('16.7378E 53.1512N', 53.1512, 16.7378);
	near('33.5 S 151.2 E', -33.5, 151.2);
	near('https://www.google.com/maps/@53.1512,16.7378,15z', 53.1512, 16.7378);
	near('https://map.meshcoreprofiles.com/?lat=53.1512&lon=16.7378&zoom=12', 53.1512, 16.7378);

	for (const text of ['Piła', '53.1512', '3dae', 'Dworcowa 5', '95, 10', '10 N 20 N', '52.1.2 21']) assert.equal(parseCoordinates(text), null, text);
});

test('parseCoordinates: a long pasted text does not freeze the page', () => {
	const start = performance.now();
	for (const filler of [' ', ', ', '1', '1 ', '°']) assert.equal(parseCoordinates(`1${filler.repeat(3000)}x`), null);
	assert.ok(performance.now() - start < 1000);
});

test('formatDistance / curvatureDrop', () => {
	assert.equal(formatDistance(999.6), '1000 m');
	assert.equal(formatDistance(1500), '1.50 km');
	assert.equal(curvatureDrop(0, 1000), 0);
});
