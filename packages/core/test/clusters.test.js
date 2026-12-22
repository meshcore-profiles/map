import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLUSTER_TIERS, clusterTier, formatClusterCount } from '../src/clusters.js';

test('a cluster grows with its count and shows it shortened', () => {
	assert.deepEqual([2, 9, 10, 99, 100, 999, 1000, 50000].map(count => clusterTier(count).name), ['small', 'small', 'medium', 'medium', 'large', 'large', 'huge', 'huge']);
	assert.deepEqual([7, 999, 1000, 1249, 40877, 1500000].map(formatClusterCount), ['7', '999', '1K', '1.2K', '41K', '1.5M']);
});

test('the website draws the clusters in the shared sizes', () => {
	const css = readFileSync(new URL('../../../apps/web/public/css/map/maplibre.css', import.meta.url), 'utf8');
	const rule = selector => css.slice(css.indexOf(`${selector} {`)).split('}')[0];

	for (const { name, size, fontSize } of CLUSTER_TIERS) {
		assert.match(rule(`.marker-cluster-${name} div`), new RegExp(`--size: ${size}px;\\s+font-size: ${fontSize}px;`), name);
	}
});
