import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBasemapCatalog, failuresByName, MAPTILER_HYBRID_NAME, OPENSTREETMAP_NAME } from '../src/basemaps.js';
import { isViewInRegion, SITES, toMaplibreView } from '../src/sites.js';

const catalogOf = region => createBasemapCatalog({ maptilerApiKey: 'key-12345', maptilerHybridMapId: SITES[region].maptilerHybridMapId });

test('a failed map is retried where its address differs, and stays failed where it is the same', () => {
	const poland = catalogOf('pl');
	const log = Object.fromEntries([MAPTILER_HYBRID_NAME, OPENSTREETMAP_NAME].map(name => [poland.byName(name).url, { status: 403 }]));

	assert.deepEqual(Object.keys(failuresByName(poland, log)).sort(), [MAPTILER_HYBRID_NAME, OPENSTREETMAP_NAME].sort());
	assert.deepEqual(Object.keys(failuresByName(catalogOf('all'), log)), [OPENSTREETMAP_NAME]);
});

test('the map is moved to a region only when it looks elsewhere', () => {
	const krakow = { center: [19.94, 50.06], zoom: 12 };
	const berlin = { center: [13.4, 52.52], zoom: 10 };

	assert.ok(isViewInRegion(SITES.pl, krakow));
	assert.ok(isViewInRegion(SITES.pl, toMaplibreView(SITES.pl.defaultView)));
	assert.ok(!isViewInRegion(SITES.pl, berlin));
	assert.ok(!isViewInRegion(SITES.pl, { center: [19, 52], zoom: 2 }));
	assert.ok(isViewInRegion(SITES.all, berlin));
});
