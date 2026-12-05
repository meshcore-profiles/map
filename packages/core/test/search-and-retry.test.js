import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basemapRetryDelay, withoutBasemapFailure } from '../src/basemaps.js';
import { searchNodes, searchNodesAsync } from '../src/nodes.js';

const nodes = Array.from({ length: 500 }, (_, i) => ({ adv_name: `Node ${(i * 37) % 500}`, public_key: i.toString(16).padStart(4, '0') }));
// A clock that moves on at every look, so every slice is over at once.
const slices = () => {
	let time = 0;

	return { sliceMs: 1, clock: () => time++ };
};

test('a search run in slices finds what one run at once does', async () => {
	let turns = 0;
	for (const query of ['node 1', '00', 'missing', '']) {
		const found = await searchNodesAsync(nodes, query, { ...slices(), yieldTurn: async () => turns++ });

		assert.deepEqual(found, searchNodes(nodes, query));
	}
	assert.ok(turns > 0);
});

test('an aborted search gives nothing', async () => {
	const controller = new AbortController();

	assert.equal(await searchNodesAsync(nodes, 'node', { ...slices(), signal: controller.signal, yieldTurn: async () => controller.abort() }), null);
});

test('a failed map is retried less and less often, up to a limit', () => {
	assert.ok(basemapRetryDelay(0) < basemapRetryDelay(1));
	assert.equal(basemapRetryDelay(20), basemapRetryDelay(30));
	assert.deepEqual(withoutBasemapFailure({ a: { status: 0 }, b: { status: 403 } }, 'a'), { b: { status: 403 } });
});
