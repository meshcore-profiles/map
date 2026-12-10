import assert from 'node:assert/strict';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { pack } from 'msgpackr';
import { createNodeBundles } from '../utils/nodeBundles.js';
import { createHealthHandler, createNodesHandler, MAX_DATA_AGE_MS } from '../utils/nodeHandlers.js';

const KEY = 'ab'.repeat(32);
const REFRESHED_AT = new Date('2026-12-04T09:00:00Z');
const SOURCE = pack([{ pk: Buffer.from(KEY, 'hex'), t: 2, n: 'Repeater' }]);

const setup = ({ source = SOURCE, refreshedAt = REFRESHED_AT } = {}) => {
	const reads = [];
	const getBundle = createNodeBundles(async region => {
		reads.push(region);
		return source;
	});

	return { reads, sources: { getBundle, getLastRefreshedAt: async () => refreshedAt } };
};

// Runs a handler against the parts of an Express request and response it uses.
const run = async (handler, { query = {}, accepts = [], fresh = false } = {}) => {
	const res = {
		statusCode: 200,
		headers: {},
		body: undefined,
		set(name, value) { this.headers[name] = value; return this; },
		removeHeader(name) { delete this.headers[name]; },
		vary(name) { this.headers.Vary = name; },
		status(code) { this.statusCode = code; return this; },
		json(body) { this.body = body; return this; },
		send(body) { this.body = body; return this; },
		end() { return this; },
	};

	await handler({ query, fresh, t: key => key, acceptsEncodings: name => (accepts.includes(name) ? name : false) }, res);
	return res;
};

test('the node set is sent as it is cached', async () => {
	const res = await run(createNodesHandler(setup().sources), { query: { region: 'all' } });

	assert.equal(res.headers['Content-Type'], 'application/octet-stream');
	assert.deepEqual(res.body, SOURCE);
});

test('the node set needs a known region, and each region has its own tag', async () => {
	const { reads, sources } = setup();
	const handler = createNodesHandler(sources);

	for (const query of [{}, { region: 'de' }, { region: ['pl', 'all'] }, { region: 'constructor' }]) {
		assert.equal((await run(handler, { query })).statusCode, 400);
	}
	assert.equal(reads.length, 0);

	const pl = await run(handler, { query: { region: 'pl' } });
	const all = await run(handler, { query: { region: 'all' } });
	assert.notEqual(pl.headers.ETag, all.headers.ETag);
	assert.deepEqual(reads, ['pl', 'all']);
});

test('the node set is compressed as the client accepts and tells its decoded size', async () => {
	const handler = createNodesHandler(setup().sources);
	const query = { region: 'pl' };
	const plain = await run(handler, { query });

	assert.equal(plain.headers['Content-Encoding'], undefined);
	for (const [accepts, encoding, decode] of [[['gzip', 'br'], 'br', zlib.brotliDecompressSync], [['gzip'], 'gzip', zlib.gunzipSync]]) {
		const res = await run(handler, { query, accepts });

		assert.equal(res.headers['Content-Encoding'], encoding);
		assert.equal(res.headers.Vary, 'Accept-Encoding');
		assert.equal(res.headers['X-Data-Length'], String(plain.body.length));
		assert.deepEqual(decode(res.body), plain.body);
	}
});

test('an unchanged node set is answered without reading it, and requests share one build', async () => {
	const { reads, sources } = setup();
	const handler = createNodesHandler(sources);
	const request = { query: { region: 'pl' } };

	assert.equal((await run(handler, { ...request, fresh: true })).statusCode, 304);
	assert.equal(reads.length, 0);

	await Promise.all([run(handler, request), run(handler, request)]);
	await run(handler, request);
	assert.equal(reads.length, 1);
});

test('without cached nodes the answer is 503 and the next request tries again', async () => {
	const { reads, sources } = setup({ source: null });
	const handler = createNodesHandler(sources);
	const request = { query: { region: 'pl' } };

	const res = await run(handler, request);
	assert.equal(res.statusCode, 503);
	assert.equal(res.headers.ETag, undefined);
	assert.equal(res.headers['Cache-Control'], 'no-store');

	await run(handler, request);
	assert.equal(reads.length, 2);
});

test('health turns to 503 once the nodes stop being refreshed', async () => {
	const check = async (refreshedAt, age) => (await run(createHealthHandler({ getLastRefreshedAt: async () => refreshedAt, now: () => REFRESHED_AT.getTime() + age }))).statusCode;

	assert.equal(await check(REFRESHED_AT, MAX_DATA_AGE_MS), 200);
	assert.equal(await check(REFRESHED_AT, MAX_DATA_AGE_MS + 1), 503);
	assert.equal(await check(null, 0), 503);
});
