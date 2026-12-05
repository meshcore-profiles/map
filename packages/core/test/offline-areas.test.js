import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detailLevel, isTileJson, MAX_DETAIL_ZOOM, OFFLINE_DOWNLOAD, pinStyle, planOfflineArea, tileVersionRewrite, reachesSizeLimit } from '../src/offline-areas.js';

const tileJson = version => ({ tiles: [`https://tiles.openfreemap.org/planet/${version}/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14 });

test('a small area is saved with street detail, within the provider limits', () => {
	const plan = planOfflineArea([21.0, 52.22, 21.05, 52.25]);

	assert.equal(plan.maxZoom, MAX_DETAIL_ZOOM);
	assert.ok(plan.tiles > 0 && plan.tiles <= OFFLINE_DOWNLOAD.maxTiles);
	assert.ok(plan.bytes <= OFFLINE_DOWNLOAD.maxBytes);
	assert.equal(detailLevel(plan.maxZoom), 'full');
});

test('a larger area loses detail, down to an overview of a country, and a continent is too large', () => {
	const province = planOfflineArea([20.0, 51.5, 22.0, 52.8]);

	assert.ok(province.maxZoom < MAX_DETAIL_ZOOM);
	assert.ok(province.tiles <= OFFLINE_DOWNLOAD.maxTiles);
	assert.equal(detailLevel(planOfflineArea([14.1, 49.0, 24.2, 54.9]).maxZoom), 'overview');
	assert.equal(planOfflineArea([-10, 35, 40, 70]), null);
});

test('unusable bounds give no plan', () => {
	for (const bounds of [null, [1, 2, 3], [179, 10, -179, 11], [1, 2, 1, 3], [Number.NaN, 0, 1, 1]]) assert.equal(planOfflineArea(bounds), null);
});

test('only OpenFreeMap tile addresses are accepted', () => {
	assert.ok(isTileJson(tileJson('20261122_001_pt')));
	assert.ok(!isTileJson({ tiles: ['https://example.com/{z}/{x}/{y}.pbf'] }));
	assert.ok(!isTileJson({}));
});

test('pinning writes the tile addresses into the style and leaves the other sources', () => {
	const style = { version: 8, sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, shade: { type: 'raster' } } };
	const pinned = pinStyle(style, tileJson('v1'));

	assert.equal(pinned.sources.openmaptiles.url, undefined);
	assert.deepEqual(pinned.sources.openmaptiles.tiles, tileJson('v1').tiles);
	assert.equal(pinned.sources.shade, style.sources.shade);
	assert.equal(style.sources.openmaptiles.url, 'https://tiles.openfreemap.org/planet');
});

test('requests for the pinned version are rewritten to the current one', () => {
	const rewrite = tileVersionRewrite(tileJson('20261122_001_pt'), tileJson('20261129_001_pt'));
	const url = 'https://tiles.openfreemap.org/planet/20261122_001_pt/14/1/2.pbf';

	assert.equal(url.replace(new RegExp(rewrite.find), rewrite.replace), 'https://tiles.openfreemap.org/planet/20261129_001_pt/14/1/2.pbf');
	assert.equal(tileVersionRewrite(tileJson('v1'), tileJson('v1')), null);
	assert.equal(tileVersionRewrite(tileJson('v1'), null), null);
});

test('a download is stopped before the size limit of the provider, and no planned one gets that far', () => {
	assert.equal(reachesSizeLimit(OFFLINE_DOWNLOAD.maxBytes), true);
	assert.equal(reachesSizeLimit(OFFLINE_DOWNLOAD.maxBytes * 0.9), false);
});
