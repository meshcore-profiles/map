import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeNodes } from '../src/node-summary.js';

const WARSAW = { lat: 52.23, lon: 21.01 };
const near = { adv_name: 'near', lat: 52.25, lon: 21.01 };
const far = { adv_name: 'far', lat: 50.06, lon: 19.94 };
const byType = { 1: [near], 2: [far, near], 4: [] };

test('nodes are counted by type', () => {
	const { counts, total, nearby, nearest } = summarizeNodes(byType);

	assert.deepEqual(counts, { 1: 1, 2: 2, 3: 0, 4: 0 });
	assert.equal(total, 3);
	assert.equal(nearby, 0);
	assert.equal(nearest, null);
});

test('repeaters around the user are counted and the closest one is named', () => {
	const { nearby, nearest } = summarizeNodes(byType, WARSAW);

	assert.equal(nearby, 1);
	assert.equal(nearest.node, near);
	assert.ok(nearest.distance > 2000 && nearest.distance < 2500);
});

test('without repeaters there is no closest one', () => {
	assert.equal(summarizeNodes({ 1: [near] }, WARSAW).nearest, null);
});
