import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBasemapCatalog, OPENFREEMAP_NAME, OPENSTREETMAP_NAME } from '../src/basemaps.js';

test('a client that cannot stop prefetching gets no map whose provider forbids it', () => {
	const names = catalog => catalog.listed.map(item => item.name);
	const without = createBasemapCatalog({ cachesTiles: true, prefetches: true });

	for (const name of [OPENSTREETMAP_NAME, 'CyclOSM', 'Humanitarian OSM']) {
		assert.ok(names(createBasemapCatalog({ cachesTiles: true })).includes(name));
		assert.ok(!names(without).includes(name));
		assert.equal(without.byName(name), undefined);
		assert.ok(!without.fallbackChain.includes(name));
	}
	assert.equal(without.defaultName, OPENFREEMAP_NAME);
});
