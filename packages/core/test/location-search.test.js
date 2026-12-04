import test from 'node:test';
import assert from 'node:assert/strict';
import { searchPosition } from '../src/location-search.js';

const rough = { lat: 52, lon: 21, accuracy: 900 };
const better = { lat: 52, lon: 21, accuracy: 80 };
const precise = { lat: 52, lon: 21, accuracy: 8 };

// A source of fixes arriving after the given delays: [[ms, fix], ...].
const source = schedule => {
	const state = { removed: false };
	const watch = async onFix => {
		const timers = schedule.map(([ms, fix]) => setTimeout(onFix, ms, fix));

		return {
			remove: () => {
				state.removed = true;
				timers.forEach(clearTimeout);
			},
		};
	};

	return { state, watch };
};

const search = (schedule, options) => {
	const { state, watch } = source(schedule);

	return { state, result: searchPosition({ watch, settleMs: 40, timeoutMs: 120, ...options }) };
};

test('a precise fix ends the search at once', async () => {
	const { state, result } = search([[1, rough], [5, precise], [10, better]]);

	assert.equal(await result, precise);
	assert.equal(state.removed, true);
});

test('without GPS the best rough fix is taken after settling', async () => {
	const { result } = search([[1, rough], [5, better], [10, rough], [100, precise]]);

	assert.equal(await result, better);
});

test('a first fix arriving late is still taken', async () => {
	const { result } = search([[70, rough]]);

	assert.equal(await result, rough);
});

test('no fix at all gives null', async () => {
	const { state, result } = search([]);

	assert.equal(await result, null);
	assert.equal(state.removed, true);
});

test('an approximate permission is not waited on', async () => {
	const { result } = search([[1, rough], [5, precise]], { coarse: true });

	assert.equal(await result, rough);
});

test('an aborted search gives nothing and stops the updates', async () => {
	const controller = new AbortController();
	const { state, result } = search([[1, rough]], { signal: controller.signal });
	setTimeout(() => controller.abort(), 10);

	assert.equal(await result, null);
	assert.equal(state.removed, true);
});

test('a source that cannot start fails the search', async () => {
	await assert.rejects(searchPosition({ watch: () => Promise.reject(new Error('no provider')) }), /no provider/);
});
