import test from 'node:test';
import assert from 'node:assert/strict';
import { toastDuration } from '../src/toast.js';

test('a toast stays longer the more text it has', () => {
	assert.equal(toastDuration('Saved'), 3000);
	assert.ok(toastDuration('x'.repeat(60)) > toastDuration('x'.repeat(30)));
	assert.equal(toastDuration('<b>ab</b>'), toastDuration('ab'));
	assert.equal(toastDuration('x'.repeat(5000)), 15000);
	assert.equal(toastDuration(undefined), 3000);
});
