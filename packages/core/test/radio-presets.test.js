import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRadioPresetsStore, PRESETS_MAX_AGE_MS, PRESETS_RESUME_MAX_AGE_MS, PRESETS_RETRY_AFTER_MS } from '../src/radio-presets.js';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const list = title => [{ title, description: '', frequency: '869.525', bandwidth: '62.5', spreadingFactor: '8', codingRate: '8' }];

const setup = (saved = null) => {
	const device = { saved };
	const server = { data: list('New'), offline: false, requests: 0 };
	const clock = { now: NOW };
	const store = createRadioPresetsStore({
		readSaved: async () => device.saved,
		save: async copy => {
			device.saved = copy;
		},
		fetchData: async () => {
			server.requests++;
			if (server.offline) throw new Error('offline');

			return server.data;
		},
		now: () => clock.now,
	});
	const names = () => store.getState().presets?.map(preset => preset.name);

	return { store, device, server, clock, names };
};

test('the saved presets stay without a network, including a copy of an earlier version', async () => {
	for (const saved of [{ fetchedAt: NOW - PRESETS_MAX_AGE_MS, data: list('Saved') }, list('Saved')]) {
		const { store, server, names } = setup(saved);
		server.offline = true;

		assert.equal(await store.refresh(), false);
		assert.deepEqual(names(), ['Saved']);
		assert.equal(store.getState().syncing, false);
	}
});

test('a fetched list is shown and saved', async () => {
	const { store, device, names } = setup();

	assert.equal(await store.refresh(), true);
	assert.deepEqual(names(), ['New']);
	assert.deepEqual(device.saved, { fetchedAt: NOW, data: list('New') });
});

test('an unusable answer never replaces the saved list', async () => {
	const saved = { fetchedAt: NOW, data: list('Saved') };
	for (const data of [[], null, { success: false }, [{}]]) {
		const { store, device, server, names } = setup(saved);
		server.data = data;

		assert.equal(await store.refresh(), false);
		assert.deepEqual(names(), ['Saved']);
		assert.equal(device.saved, saved);
	}
});

test('without a copy and without a network the list is empty', async () => {
	const { store, server } = setup();
	server.offline = true;
	await store.refresh();

	assert.deepEqual(store.getState().presets, []);
});

test('refreshes asked for together make one request', async () => {
	const { store, server } = setup();
	await Promise.all([store.refresh(), store.refresh(), store.refreshIfOlder(0)]);

	assert.equal(server.requests, 1);
});

test('the age of the copy and a recent failure decide about an automatic refresh', async () => {
	const { store, server, clock } = setup({ fetchedAt: NOW, data: list('Saved') });

	await store.refreshIfOlder(PRESETS_RESUME_MAX_AGE_MS);
	assert.equal(server.requests, 0);

	clock.now += PRESETS_MAX_AGE_MS;
	server.offline = true;
	await store.refreshIfOlder(PRESETS_MAX_AGE_MS, { retryAfterMs: PRESETS_RETRY_AFTER_MS });
	await store.refreshIfOlder(PRESETS_MAX_AGE_MS, { retryAfterMs: PRESETS_RETRY_AFTER_MS });
	assert.equal(server.requests, 1);

	// Coming back to the app tries at once.
	server.offline = false;
	await store.refreshIfOlder(PRESETS_RESUME_MAX_AGE_MS);
	assert.equal(server.requests, 2);
});

test('a copy from the future of a clock set back is fetched again', async () => {
	const { store, server } = setup({ fetchedAt: NOW + 1000, data: list('Saved') });
	await store.refreshIfOlder(PRESETS_MAX_AGE_MS);

	assert.equal(server.requests, 1);
});
