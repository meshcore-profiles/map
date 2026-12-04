import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNodesStore } from '../src/nodes-store.js';

const NOW = Date.parse('2026-12-04T12:00:00Z');

// A store over files in memory. A downloaded "set" is its node count written as text; anything else does not decode.
const setup = (saved = {}) => {
	const files = new Map(Object.entries(saved));
	const server = { body: '10', fail: false };
	const fileOf = initial => {
		let name = initial;

		return {
			get exists() {
				return files.has(name);
			},
			get size() {
				return files.get(name).length;
			},
			write: text => files.set(name, text),
			read: () => files.get(name),
			async move(destination) {
				files.set(destination.name, files.get(name));
				files.delete(name);
				name = destination.name;
			},
			delete: () => files.delete(name),
			get name() {
				return name;
			},
		};
	};
	const store = createNodesStore({
		fileOf,
		now: () => NOW,
		readJson: async name => files.has(name) ? JSON.parse(files.get(name)) : null,
		writeJson: async (name, value) => files.set(name, JSON.stringify(value)),
		fetchFile: async (region, file) => {
			file.write(server.body);
			if (server.fail) throw new Error('offline');
		},
		decode: async (file, onProgress) => {
			onProgress?.(0.5);
			const count = Number(file.read());
			if (!Number.isInteger(count)) throw new Error('broken');

			return { nodes: new Array(count).fill({}) };
		},
	});

	return { store, files, server };
};

const SAVED = { 'nodes-pl.bin': '100', 'nodes-pl.json': JSON.stringify({ fetchedAt: 1, count: 100 }) };

test.beforeEach(t => t.mock.method(console, 'error', () => undefined));

test('a download is saved with its description and leaves no temp file', async () => {
	const { store, files } = setup();

	assert.equal((await store.download('pl')).nodes.length, 10);
	assert.deepEqual(await store.readInfo('pl'), { fetchedAt: NOW, count: 10 });
	assert.deepEqual([...files.keys()].sort(), ['nodes-pl.bin', 'nodes-pl.json']);
});

test('an interrupted, broken, canceled or much smaller download keeps the saved copy', async () => {
	const { store, files, server } = setup(SAVED);
	const canceled = AbortSignal.abort();
	const cases = [
		[{ body: '10', fail: true }, {}],
		[{ body: '<html>', fail: false }, {}],
		[{ body: '90', fail: false }, { signal: canceled }],
		[{ body: '10', fail: false }, { keptCount: () => 100 }],
	];

	for (const [response, options] of cases) {
		Object.assign(server, response);
		await assert.rejects(store.download('pl', options));
		assert.deepEqual(Object.fromEntries(files), SAVED);
	}
});

test('preparing is reported once the set is here, and a cancel stops it', async () => {
	const { store, files } = setup(SAVED);
	const controller = new AbortController();
	const shares = [];
	const onProcessing = share => {
		shares.push(share);
		controller.abort();
	};

	await assert.rejects(store.download('pl', { signal: controller.signal, onProcessing }));
	assert.deepEqual(shares, [0]);
	assert.deepEqual(Object.fromEntries(files), SAVED);
});

test('a much smaller set is accepted when no copy has to be kept', async () => {
	const { store, server } = setup(SAVED);
	server.body = '10';

	await store.download('pl', { keptCount: () => 0 });
	assert.equal((await store.read('pl')).nodes.length, 10);
});

test('data without its description is not a copy, and unreadable data reads as none', async () => {
	const cut = setup({ 'nodes-pl.bin': '100' }).store;
	assert.equal(cut.has('pl'), false);
	assert.equal(cut.sizeOf('pl'), 0);
	assert.equal(await cut.read('pl'), null);

	const broken = setup({ ...SAVED, 'nodes-pl.bin': 'x' }).store;
	assert.equal(await broken.read('pl'), null);
});
