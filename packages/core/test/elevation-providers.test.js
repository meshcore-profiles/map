import test from 'node:test';
import assert from 'node:assert/strict';
import { createElevationProvider, fetchElevationsChunked } from '../src/elevation-providers.js';

test('createElevationProvider: refuses incomplete data', async () => {
	const provider = createElevationProvider({
		getSefinekApi: () => 'http://x',
		pack: v => v,
		unpack: () => ({ results: [{ elevation: 1 }, { elevation: null }] }),
		fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }),
	});
	await assert.rejects(() => provider.fetch([{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }]), /incomplete/);
});

test('fetchElevationsChunked splits the points into batches', async () => {
	const calls = [];
	const fetch = async pts => {
		calls.push(pts.length);
		return pts.map((_, i) => i);
	};
	const out = await fetchElevationsChunked({ maxBatchSize: 2, fetch }, [1, 2, 3, 4, 5]);
	assert.deepEqual(calls, [2, 2, 1]);
	assert.equal(out.length, 5);
});

test('fetchElevationsChunked passes the signal on and stops once canceled', async () => {
	const controller = new AbortController();
	const signals = [];
	const fetch = async (points, signal) => {
		signals.push(signal);
		controller.abort();
		return points;
	};

	await assert.rejects(() => fetchElevationsChunked({ maxBatchSize: 1, fetch }, [1, 2], undefined, controller.signal), /canceled/);
	assert.deepEqual(signals.map(signal => signal.aborted), [true]);
});
