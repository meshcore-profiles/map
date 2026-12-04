import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWithSavedCopy } from '../src/saved-fallback.js';

const failure = status => Object.assign(new Error(`status ${status}`), { status });

const run = ({ load, saved = null, graceMs = 1000 }) => {
	const log = { saved: [], refused: [] };
	const result = loadWithSavedCopy({
		load,
		readSaved: async () => saved,
		save: value => log.saved.push(value),
		graceMs,
		onLateRefusal: error => log.refused.push(error.status),
	});

	return { result, log };
};

// A request answered by hand, after the grace time has passed.
const pending = () => {
	let resolve, reject;
	const promise = new Promise((...settlers) => {
		[resolve, reject] = settlers;
	});

	return { load: () => promise, resolve, reject };
};

const settle = () => new Promise(resolve => setImmediate(resolve));
const copy = { value: 'old', current: true };

test('an answer in time wins over the saved copy and replaces it', async () => {
	const { result, log } = run({ load: async () => 'new', saved: copy });

	assert.equal(await result, 'new');
	assert.deepEqual(log.saved, ['new']);
});

test('the saved copy stands in when there is no usable answer', async () => {
	for (const status of [0, undefined, 408, 429, 500, 503]) {
		assert.equal(await run({ load: async () => { throw failure(status); }, saved: copy }).result, 'old', `status ${status}`);
	}

	await assert.rejects(run({ load: async () => { throw failure(503); } }).result, { status: 503 });
});

test('a refusal is not answered with the saved copy', async () => {
	for (const status of [401, 403, 404]) {
		await assert.rejects(run({ load: async () => { throw failure(status); }, saved: copy }).result, { status });
	}
});

test('a slow answer is not waited for, and is still saved once it comes', async () => {
	const request = pending();
	const { result, log } = run({ load: request.load, saved: copy, graceMs: 1 });

	assert.equal(await result, 'old');
	request.resolve('new');
	await settle();
	assert.deepEqual(log, { saved: ['new'], refused: [] });
});

test('only a late refusal is reported', async () => {
	for (const [status, refused] of [[403, [403]], [503, []], [0, []]]) {
		const request = pending();
		const { result, log } = run({ load: request.load, saved: copy, graceMs: 1 });

		await result;
		request.reject(failure(status));
		await settle();
		assert.deepEqual(log.refused, refused);
	}
});

test('a copy saved for another request is used only after the answer fails', async () => {
	const request = pending();
	const { result } = run({ load: request.load, saved: { value: 'other', current: false }, graceMs: 1 });
	let done = false;
	void result.then(() => { done = true; });

	await new Promise(resolve => setTimeout(resolve, 20));
	assert.equal(done, false);
	request.reject(failure(0));
	assert.equal(await result, 'other');
});
