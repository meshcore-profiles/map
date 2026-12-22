import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLineOfSight, sampleLine } from '../src/los.js';

test('analyzeLineOfSight: flat terrain is clear, a hill blocks', () => {
	const a = { lat: 52, lng: 21 };
	const b = { lat: 52, lng: 21.1 };
	const samplePoints = sampleLine(a, b, 11);
	const flat = new Array(11).fill(100);
	const clear = analyzeLineOfSight({ pointA: a, samplePoints, elevations: flat, heightA: 10, heightB: 10 });
	assert.equal(clear.obstructed, false);
	assert.ok(clear.worstClearance > 0);

	const hill = [...flat];
	hill[5] = 400;
	const blocked = analyzeLineOfSight({ pointA: a, samplePoints, elevations: hill, heightA: 10, heightB: 10 });
	assert.equal(blocked.obstructed, true);
	assert.ok(blocked.worstClearance < 0);
});
