import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeGlyphBatches } from '../src/glyph-batches.js';

const batches = count => Array.from({ length: count }, (_, index) => ({ [`glyph-${index}`]: `image-${index}` }));

test('a few small batches are left as they are', () => {
	assert.equal(mergeGlyphBatches([]), null);
	assert.equal(mergeGlyphBatches(batches(3), { size: 4, spare: 2 }), null);
});

test('piled up batches are merged without losing a marker', () => {
	const merged = mergeGlyphBatches(batches(10), { size: 4, spare: 2 });

	assert.equal(merged.length, 3);
	assert.deepEqual(Object.assign({}, ...merged), Object.assign({}, ...batches(10)));
	assert.equal(mergeGlyphBatches(merged, { size: 4, spare: 2 }), null);
});

test('a marker saved twice is kept once', () => {
	const merged = mergeGlyphBatches([...batches(5), ...batches(5)], { size: 10, spare: 0 });

	assert.equal(merged.length, 1);
	assert.equal(Object.keys(merged[0]).length, 5);
});
