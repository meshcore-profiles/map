import assert from 'node:assert/strict';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { pack, unpack } from 'msgpackr';
import { createNodeBundles } from '../utils/nodeBundles.js';
import { createHealthHandler, createNodeLinkHandler, createNodesHandler, MAX_DATA_AGE_MS } from '../utils/nodeHandlers.js';

const KEY = 'ab'.repeat(32);
const LINK = Buffer.from([1, 2, 3, 4]);
const REFRESHED_AT = new Date('2026-12-04T09:00:00Z');
const SOURCE = pack([{ pk: Buffer.from(KEY, 'hex'), t: 2, n: 'Repeater', l: LINK }]);

const setup = ({ source = SOURCE, refreshedAt = REFRESHED_AT } = {}) => {
	const reads = [];
	const getBundle = createNodeBundles(async region => {
		reads.push(region);
		return source;
	});

	return { reads, sources: { getBundle, getLastRefreshedAt: async () => refreshedAt } };
};

// Runs a handler against the parts of an Express request and response it uses.
const run = async (handler, { query = {}, params = {}, accepts = [], fresh = false } = {}) => {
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

	await handler({ query, params, fresh, t: key => key, acceptsEncodings: name => (accepts.includes(name) ? name : false) }, res);
	return res;
};

test('the slim node set leaves out the contact links, the first version keeps them', async () => {
	const { sources } = setup();

	const slim = await run(createNodesHandler({ ...sources, slim: true }));
	const full = await run(createNodesHandler({ ...sources, slim: false }));

	assert.equal(unpack(slim.body)[0].l, undefined);
	assert.equal(unpack(slim.body)[0].n, 'Repeater');
	assert.deepEqual(unpack(full.body)[0].l, LINK);
	assert.notEqual(slim.headers.ETag, full.headers.ETag);
});

test('the node set is compressed as the client accepts and tells its decoded size', async () => {
	const handler = createNodesHandler({ ...setup().sources, slim: true });
	const plain = await run(handler);

	assert.equal(plain.headers['Content-Encoding'], undefined);
	for (const [accepts, encoding, decode] of [[['gzip', 'br'], 'br', zlib.brotliDecompressSync], [['gzip'], 'gzip', zlib.gunzipSync]]) {
		const res = await run(handler, { accepts });

		assert.equal(res.headers['Content-Encoding'], encoding);
		assert.equal(res.headers.Vary, 'Accept-Encoding');
		assert.equal(res.headers['X-Data-Length'], String(plain.body.length));
		assert.deepEqual(decode(res.body), plain.body);
	}
});

test('an unchanged node set is answered without reading it, and requests share one build', async () => {
	const { reads, sources } = setup();
	const handler = createNodesHandler({ ...sources, slim: true });

	assert.equal((await run(handler, { fresh: true })).statusCode, 304);
	assert.equal(reads.length, 0);

	await Promise.all([run(handler), run(handler)]);
	await run(handler);
	assert.equal(reads.length, 1);
});

test('without cached nodes the answer is 503 and the next request tries again', async () => {
	const { reads, sources } = setup({ source: null });
	const handler = createNodesHandler({ ...sources, slim: true });

	const res = await run(handler);
	assert.equal(res.statusCode, 503);
	assert.equal(res.headers.ETag, undefined);
	assert.equal(res.headers['Cache-Control'], 'no-store');

	await run(handler);
	assert.equal(reads.length, 2);
});

test('the contact link of a node is given by its public key', async () => {
	const handler = createNodeLinkHandler(setup().sources);

	assert.equal((await run(handler, { params: { publicKey: KEY.toUpperCase() } })).body.data.link, LINK.toString('hex'));
	assert.equal((await run(handler, { params: { publicKey: 'cd'.repeat(32) } })).statusCode, 404);
	assert.equal((await run(handler, { params: { publicKey: 'abc' } })).statusCode, 400);
});

test('health turns to 503 once the nodes stop being refreshed', async () => {
	const check = async (refreshedAt, age) => (await run(createHealthHandler({ getLastRefreshedAt: async () => refreshedAt, now: () => REFRESHED_AT.getTime() + age }))).statusCode;

	assert.equal(await check(REFRESHED_AT, MAX_DATA_AGE_MS), 200);
	assert.equal(await check(REFRESHED_AT, MAX_DATA_AGE_MS + 1), 503);
	assert.equal(await check(null, 0), 503);
});
