import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeCache, toMegabytes } from '../src/map-cache.js';

test('stored tiles are counted per map, downloaded areas apart from browsing', () => {
	const rows = [
		['https://tiles.openfreemap.org/planet/20261122_001_pt/{z}/{x}/{y}.pbf', false, 100],
		['https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png', true, 50],
		['https://tile.openstreetmap.org/{z}/{x}/{y}.png', false, 10],
		['https://b.tile.opentopomap.org/{z}/{x}/{y}.png', false, 20],
		['https://opentopomap.org/otm/{z}/{x}/{y}.pbf', false, 12],
		['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', false, 8],
		['https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', false, 30],
		['https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', false, 40],
		['https://api.maptiler.com/maps/outdoor-v4/{z}/{x}/{y}.jpg?key=k', false, 60],
		['https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=k', false, 70],
		['https://example.com/{z}/{x}/{y}.png', false, 1],
	].map(([template, saved, bytes]) => ({ template, saved, bytes }));
	const summary = summarizeCache(rows);

	assert.deepEqual(summary.byName, {
		'OpenFreeMap': { browsed: 100, saved: 50 },
		'OpenStreetMap': { browsed: 10, saved: 0 },
		'OpenTopoMap': { browsed: 20, saved: 0 },
		'OpenTopoMap Vector (Europe)': { browsed: 20, saved: 0 },
		'Humanitarian OSM': { browsed: 30, saved: 0 },
		'CyclOSM': { browsed: 40, saved: 0 },
		'MapTiler Outdoor': { browsed: 60, saved: 0 },
		'MapTiler Hybrid': { browsed: 70, saved: 0 },
	});
	assert.equal(summary.browsed, 351);
	assert.equal(summary.saved, 50);
});

test('a stored size is never shown as nothing', () => {
	assert.equal(toMegabytes(0), '0');
	assert.equal(toMegabytes(1), '0.1');
	assert.equal(toMegabytes(2_340_000), '2.3');
	assert.equal(toMegabytes(48_600_000), '49');
});
