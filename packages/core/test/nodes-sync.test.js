import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NODES_MAX_AGE_MS, NODES_RETRY_AFTER_MS } from '../src/nodes-refresh.js';
import { createNodesSync, hasSyncFailed, isSyncing } from '../src/nodes-sync.js';

const NOW = Date.parse('2026-12-04T12:00:00Z');

test('a canceled download does not count as a failed one', () => {
	assert.equal(hasSyncFailed({ phase: 'failed' }), true);
	assert.equal(hasSyncFailed({ phase: 'failed', canceled: true }), false);
	assert.equal(hasSyncFailed({ phase: 'idle' }), false);
});

const copyOf = (count, fetchedAt) => ({ nodes: new Array(count).fill({}), byType: {}, radioOptions: {}, fetchedAt });

// A sync over saved copies in memory; every download waits until the test settles it.
const setup = (saved = {}) => {
	const clock = { now: NOW };
	const downloads = [];
	const sync = createNodesSync({
		now: () => clock.now,
		readCached: async region => saved[region] ?? null,
		download: (region, options) => new Promise((resolve, reject) => {
			downloads.push({ region, ...options, resolve: count => resolve(copyOf(count, clock.now)), reject: () => reject(new Error('offline')) });
		}),
	});

	return { sync, clock, downloads };
};

const tick = () => new Promise(resolve => setImmediate(resolve));

test.beforeEach(t => t.mock.method(console, 'warn', () => undefined));

test('a fresh copy is shown without a download, an old one is refreshed behind it', async () => {
	const { sync, clock, downloads } = setup({ pl: copyOf(10, NOW) });

	assert.equal(await sync.sync('pl'), true);
	assert.equal(downloads.length, 0);

	clock.now += NODES_MAX_AGE_MS.pl;
	const done = sync.sync('pl', { auto: true });
	await tick();
	assert.equal(sync.getData().nodes.length, 10);
	assert.deepEqual([sync.getStatus().phase, sync.getStatus().manual], ['downloading', false]);
	assert.equal(downloads[0].keptCount(), 10);

	downloads[0].resolve(12);
	assert.equal(await done, true);
	assert.equal(sync.getData().nodes.length, 12);
	assert.deepEqual(sync.getStatus(), { phase: 'idle' });
});

test('a second request joins the running download, and one from the user makes it theirs', async () => {
	const { sync, downloads } = setup({ pl: copyOf(10, NOW) });
	await sync.sync('pl');

	const first = sync.sync('pl', { force: true });
	const second = sync.sync('pl', { force: true, manual: true });
	assert.equal(await sync.sync('pl', { auto: true }), false);
	await tick();
	assert.equal(downloads.length, 1);
	assert.equal(downloads[0].keptCount(), 0);

	downloads[0].resolve(3);
	assert.deepEqual(await Promise.all([first, second]), [true, true]);
	assert.equal(sync.getStatus().loaded, 3);
	assert.equal(sync.getStatus().update, true);
});

test('a failed or canceled change of region leaves the shown one', async () => {
	const { sync, downloads } = setup({ pl: copyOf(10, NOW) });
	await sync.sync('pl');

	const failing = sync.sync('all', { switching: true });
	await tick();
	downloads[0].reject();
	assert.equal(await failing, false);
	assert.equal(sync.getData().region, 'pl');
	assert.deepEqual([sync.getStatus().phase, sync.getStatus().switching], ['failed', true]);
	sync.abandonSwitch();
	assert.deepEqual(sync.getStatus(), { phase: 'idle' });

	const canceled = sync.sync('all', { switching: true });
	await tick();
	sync.cancel();
	assert.equal(downloads[1].signal.aborted, true);
	assert.deepEqual([sync.getData().region, sync.getStatus().phase], ['pl', 'idle']);
	downloads[1].resolve(100);
	assert.equal(await canceled, false);
	assert.equal(sync.getData().region, 'pl');
});

test('without any copy a failure is retried only after a pause, and counts as repeated', async () => {
	const { sync, clock, downloads } = setup();

	const first = sync.sync('pl');
	await tick();
	downloads[0].reject();
	await first;
	assert.deepEqual([sync.getStatus().phase, sync.getStatus().repeated], ['failed', false]);

	assert.equal(await sync.sync('pl', { auto: true }), false);
	assert.equal(sync.getStatus().phase, 'failed');

	clock.now += NODES_RETRY_AFTER_MS;
	const second = sync.sync('pl', { auto: true });
	await tick();
	downloads[1].reject();
	await second;
	assert.equal(sync.getStatus().repeated, true);
});

test('a canceled refresh is not started again by the periodic check', async () => {
	const { sync, clock, downloads } = setup({ pl: copyOf(10, NOW - NODES_MAX_AGE_MS.pl) });

	void sync.sync('pl');
	await tick();
	sync.cancel();
	assert.equal(isSyncing(sync.getStatus()), false);

	clock.now += NODES_RETRY_AFTER_MS;
	await sync.sync('pl', { auto: true });
	assert.equal(downloads.length, 1);

	clock.now += NODES_MAX_AGE_MS.pl;
	void sync.sync('pl', { auto: true });
	await tick();
	assert.equal(downloads.length, 2);
});

test('a canceled first download leaves a message and waits for the user', async () => {
	const { sync, downloads } = setup();

	void sync.sync('pl');
	await tick();
	sync.cancel();
	assert.deepEqual([sync.getStatus().phase, sync.getStatus().canceled], ['failed', true]);
	await sync.sync('pl', { auto: true });
	assert.equal(downloads.length, 1);

	void sync.sync('pl', { force: true, manual: true });
	await tick();
	assert.equal(downloads.length, 2);
});

test('preparing a downloaded set is told apart from downloading it', async () => {
	const { sync, downloads } = setup();

	const done = sync.sync('pl');
	await tick();
	const { onProgress, onProcessing } = downloads[0];
	onProgress(1);
	assert.deepEqual([sync.getStatus().processing, sync.getStatus().progress], [false, 100]);

	onProcessing(0);
	assert.deepEqual([sync.getStatus().processing, sync.getStatus().progress], [true, 0]);

	// A late report of the download changes nothing.
	onProgress(0.5);
	onProcessing(0.4);
	assert.deepEqual([sync.getStatus().processing, sync.getStatus().progress], [true, 40]);

	downloads[0].resolve(5);
	await done;
});

test('a first download and an update of a saved copy are told apart', async () => {
	const { sync, downloads } = setup({ pl: copyOf(10, NOW - NODES_MAX_AGE_MS.pl) });

	for (const [region, update] of [['pl', true], ['all', false]]) {
		const done = sync.sync(region, { manual: true });
		await tick();
		assert.equal(sync.getStatus().update, update);
		downloads.at(-1).resolve(5);
		await done;
		assert.equal(sync.getStatus().update, update);
	}
});
