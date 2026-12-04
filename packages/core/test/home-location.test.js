import test from 'node:test';
import assert from 'node:assert/strict';
import { AREA_RADII_KM, followedLocation, isWorthSaving, mayBeFromPoland, planAreasAround, sanitizeLocation } from '../src/home-location.js';
import { OFFLINE_DOWNLOAD } from '../src/offline-areas.js';

const WARSAW = { lat: 52.23, lon: 21.01 };
const BERLIN = { lat: 52.52, lon: 13.40 };

test('only a complete saved location is used', () => {
	assert.deepEqual(sanitizeLocation({ ...WARSAW, source: 'gps', extra: 1 }), { ...WARSAW, source: 'gps' });
	assert.deepEqual(sanitizeLocation({ ...WARSAW, source: 'gps', accuracy: 12 }), { ...WARSAW, source: 'gps', accuracy: 12 });
	assert.equal('accuracy' in sanitizeLocation({ ...WARSAW, source: 'gps', accuracy: -1 }), false);
	assert.equal(sanitizeLocation(null), null);
	assert.equal(sanitizeLocation(WARSAW), null);
	assert.equal(sanitizeLocation({ lat: 91, lon: 0, source: 'manual' }), null);
	assert.equal(sanitizeLocation({ lat: '52', lon: 21, source: 'manual' }), null);
});

test('a position is saved again after real movement or a much better fix', () => {
	assert.equal(isWorthSaving(WARSAW, { lat: 52.231, lon: 21.01 }), false);
	assert.equal(isWorthSaving(WARSAW, { lat: 52.24, lon: 21.01 }), true);
	assert.equal(isWorthSaving({ ...WARSAW, accuracy: 900 }, { ...WARSAW, accuracy: 10 }), true);
	assert.equal(isWorthSaving({ ...WARSAW, accuracy: 15 }, { ...WARSAW, accuracy: 10 }), false);
});

test('the Polish node set is offered for a Polish device region or a location within the bounds', () => {
	assert.equal(mayBeFromPoland('pl', null), true);
	assert.equal(mayBeFromPoland('pl', BERLIN), true);
	assert.equal(mayBeFromPoland('all', WARSAW), true);
	assert.equal(mayBeFromPoland('all', BERLIN), false);
	assert.equal(mayBeFromPoland('all', null), false);
});

test('every suggested area contains the location and fits the download limits', () => {
	for (const place of [WARSAW, { lat: 0, lon: 0 }, { lat: 69.6, lon: 18.9 }, { lat: -17, lon: 179.99 }]) {
		const areas = planAreasAround(place);
		assert.equal(areas.length, AREA_RADII_KM.length);

		for (const { bounds: [west, south, east, north], tiles, bytes } of areas) {
			assert.ok(west <= place.lon && place.lon <= east && south <= place.lat && place.lat <= north);
			assert.ok(tiles <= OFFLINE_DOWNLOAD.maxTiles && bytes <= OFFLINE_DOWNLOAD.maxBytes);
		}
	}
});

test('a move within the uncertainty of a rough fix is not saved', () => {
	const saved = { ...WARSAW, accuracy: 10 };

	assert.equal(isWorthSaving(saved, { lat: 52.24, lon: 21.01, accuracy: 2000 }), false);
	assert.equal(isWorthSaving(saved, { lat: 52.3, lon: 21.01, accuracy: 2000 }), true);
});

test('the mark of a followed location is not restored', () => {
	const followed = followedLocation({ lat: 52.23, lon: 21.01, accuracy: 10 });

	assert.equal(followed.followed, true);
	assert.deepEqual(sanitizeLocation(followed), { lat: 52.23, lon: 21.01, source: 'gps', accuracy: 10 });
});
