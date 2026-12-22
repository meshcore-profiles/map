import test from 'node:test';
import assert from 'node:assert/strict';
import { runWithTimeout } from '../src/abort.js';

test('runWithTimeout aborts a stalled task and follows the caller', async () => {
	const stalled = signal => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
	await assert.rejects(() => runWithTimeout(stalled, { timeoutMs: 5 }), /aborted/);

	const controller = new AbortController();
	const pending = runWithTimeout(stalled, { timeoutMs: 10000, signal: controller.signal });
	controller.abort();
	await assert.rejects(() => pending, /aborted/);
});
