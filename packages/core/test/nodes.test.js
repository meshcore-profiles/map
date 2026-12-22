import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, unpackMultiple } from 'msgpackr';
import { getNodeStatus } from '../../../global/utils/nodeStats.js';
import { collectFilteredNodes, countByType, createDefaultFilters, createStatusThresholds, decodeNodesAsync, formatCoords, localDayRange, MS_PER_DAY, nodesInsertedBetween, nodesInsertedSince, parseDay, prepareNode, prepareNodes, prepareNodesAsync, searchNodes, searchNodesAsync, STATS_PERIOD_DAYS, timeAgoParts } from '../src/nodes.js';

// Preparing

test('prepareNodes: inflating, statuses and indexes', () => {
	const now = Date.parse('2026-11-15T12:00:00Z');
	const day = 86400000;
	const iso = offsetDays => new Date(now - offsetDays * day).toISOString();
	const raw = [
		{ pk: new Uint8Array([1, 255]), t: 2, n: 'Repeater A', la: iso(0), id: iso(30), ud: iso(1), p: { freq: 869.618, sf: 8, cr: 5, bw: 62.5 }, s: 'u-auto', lat: 52.1, lon: 21.2 },
		{ pk: new Uint8Array([2, 0]), t: 1, n: 'Klient', la: iso(0), id: iso(3), ud: iso(12), p: {}, s: 'u-auto', lat: 50, lon: 19 },
		{ pk: new Uint8Array([3, 0]), t: 2, n: 'Reczny', la: iso(0), id: iso(3), ud: null, p: {}, s: 'm', lat: 51, lon: 20 },
	];
	const { nodes, byType, radioOptions } = prepareNodes(raw, now);
	assert.equal(nodes[0].public_key, '01ff');
	assert.equal(nodes[0].status, 'recent');
	assert.equal(nodes[1].status, 'old');
	assert.equal(nodes[2].status, 'none');
	assert.equal(byType[2].length, 2);
	assert.ok(radioOptions.freq.has('869') && radioOptions.freq.has('unknown'));

	const filters = createDefaultFilters();
	assert.equal(collectFilteredNodes(filters, byType).length, 3);
	assert.equal(collectFilteredNodes({ ...filters, nodeFilter: ['1'] }, byType).length, 1);
	assert.equal(collectFilteredNodes({ ...filters, radioFilters: { ...filters.radioFilters, freq: ['869'] } }, byType).length, 1);
	assert.equal(collectFilteredNodes({ ...filters, fromInsertDate: iso(10).slice(0, 10) }, byType).length, 2);
	assert.deepEqual(searchNodes(nodes, 'rep').map(n => n.adv_name), ['Repeater A', 'Reczny'].filter(n => n.toLowerCase().includes('rep')));
});

test('prepareNodes: equal radio settings are shared, the received nodes are left alone', () => {
	const raw = () => ({ pk: new Uint8Array([1]), t: 1, n: 'A', la: new Date(0), id: new Date(0), ud: null, p: { freq: 869.618, sf: 8, cr: 5, bw: 62.5 }, s: 'm', lat: 52.12345678, lon: 21 });
	const received = [raw(), raw()];
	const { nodes: [first, second] } = prepareNodes(received, 0);

	assert.equal(first.radio, second.radio);
	assert.equal(first.params, second.params);
	assert.deepEqual(received[0], raw());
	assert.equal(formatCoords(first), '52.123457, 21');
});

test('prepareNodesAsync: the same result as prepareNodes, yielding the thread after every chunk', async () => {
	const now = Date.parse('2026-11-15T12:00:00Z');
	const make = () => Array.from({ length: 5 }, (_, i) => ({ pk: new Uint8Array([i, 1]), t: 1 + (i % 2), n: `N${i}`, la: new Date(now).toISOString(), id: new Date(now).toISOString(), ud: new Date(now).toISOString(), p: {}, s: 'u-auto', lat: 50 + i, lon: 19 }));
	let turns = 0;
	const asyncResult = await prepareNodesAsync(make(), { now, chunkSize: 2, yieldTurn: async () => { turns++; } });
	const syncResult = prepareNodes(make(), now);

	assert.equal(turns, 2);
	assert.deepEqual(asyncResult.nodes.map(n => n.public_key), syncResult.nodes.map(n => n.public_key));
	assert.deepEqual(Object.keys(asyncResult.byType), Object.keys(syncResult.byType));
});

test('decodeNodesAsync: the same result as unpacking whole, in slices, and a cut off set is refused', async () => {
	const now = Date.parse('2026-11-15T12:00:00Z');
	const iso = new Date(now).toISOString();
	const raw = Array.from({ length: 200 }, (_, i) => ({ pk: new Uint8Array([i, 1]), t: 1 + (i % 2), n: `N${i}`, la: iso, id: iso, ud: iso, p: {}, s: 'u-auto', lat: 50, lon: 19 }));
	const bytes = pack(raw);
	let turns = 0;
	const options = { unpackMultiple, now, sliceMs: 0, yieldTurn: async () => { turns++; } };

	const result = await decodeNodesAsync(bytes, options);
	assert.deepEqual(result.nodes, prepareNodes(unpack(bytes), now).nodes);
	assert.equal(turns, 3);
	assert.deepEqual((await decodeNodesAsync(pack([]), options)).nodes, []);
	await assert.rejects(decodeNodesAsync(bytes.subarray(0, bytes.length - 10), options));
	await assert.rejects(decodeNodesAsync(Buffer.from('<html>'), options));
});

test('node statuses of the shared server code and of core use the same thresholds', () => {
	const now = Date.now();
	for (const days of [1, 4.9, 5.1, 9.9, 10.1, 19.9, 20.1]) {
		const updated = new Date(now - days * MS_PER_DAY).toISOString();
		const node = prepareNode({ s: 'u', ud: updated, la: updated, id: updated, lat: 0, lon: 0, p: {} }, createStatusThresholds(now));
		assert.equal(node.status, getNodeStatus({ s: 'u', ud: updated }), `${days} days`);
	}
});

// Searching

const manyNodes = Array.from({ length: 500 }, (_, i) => ({ adv_name: `Node ${(i * 37) % 500}`, public_key: i.toString(16).padStart(4, '0') }));
// A clock that moves on at every look, so every slice is over at once.
const slices = () => {
	let time = 0;

	return { sliceMs: 1, clock: () => time++ };
};

test('searchNodes: a public key may be typed in capital letters', () => {
	assert.equal(searchNodes([{ adv_name: 'X', public_key: 'abcdef' }], 'ABCD').length, 1);
});

test('searchNodes: alphabetical order, the limit and key matches are the same as with full sorting', () => {
	const names = ['delta', 'Alfa', 'charlie', 'bravo', 'alfa', 'echo', 'Alfa'];
	const nodes = names.map((adv_name, i) => ({ adv_name, public_key: `${i}`.repeat(64) }));
	const reference = (query, limit) => nodes
		.filter(n => n.adv_name.toLowerCase().includes(query.toLowerCase()) || n.public_key.startsWith(query))
		.sort((a, b) => a.adv_name.localeCompare(b.adv_name))
		.slice(0, limit);

	for (const [query, limit] of [['a', 3], ['a', 20], ['ALFA', 2], ['e', 1], ['3', 5], ['zzz', 5]]) {
		assert.deepEqual(searchNodes(nodes, query, limit), reference(query, limit), `${query}/${limit}`);
	}

	assert.deepEqual(searchNodes(nodes, '', 5), []);
});

test('a search run in slices finds what one run at once does', async () => {
	let turns = 0;
	for (const query of ['node 1', '00', 'missing', '']) {
		const found = await searchNodesAsync(manyNodes, query, { ...slices(), yieldTurn: async () => turns++ });

		assert.deepEqual(found, searchNodes(manyNodes, query));
	}
	assert.ok(turns > 0);
});

test('an aborted search gives nothing', async () => {
	const controller = new AbortController();

	assert.equal(await searchNodesAsync(manyNodes, 'node', { ...slices(), signal: controller.signal, yieldTurn: async () => controller.abort() }), null);
});

// Dates and statistics

test('parseDay takes only a full date', () => {
	assert.equal(parseDay('2026-01-02'), Date.parse('2026-01-02'));
	assert.ok(Number.isNaN(parseDay('2026-1-2')));
});

test('a day range counts both days whole and leaves an unfinished side open', () => {
	assert.deepEqual(localDayRange('', '2026-1'), { from: -Infinity, to: Infinity });

	const nodes = ['2026-01-01T00:00:00', '2026-01-02T23:59:59', '2026-01-03T00:00:00'].map(text => ({ insertDate: new Date(text) }));
	assert.deepEqual(nodesInsertedBetween(nodes, localDayRange('2026-01-01', '2026-01-02')), [nodes[1], nodes[0]]);
});

test('timeAgoParts gives the largest unit, and nothing under a minute', () => {
	assert.deepEqual(timeAgoParts(0, 90 * 1000), { count: 1, unit: 'minute' });
	assert.equal(timeAgoParts(1000, 1500), null);
});

test('statistics helpers count nodes by type and by insert date', () => {
	const now = Date.now();
	const node = (type, daysAgo) => ({ type, insertDate: new Date(now - daysAgo * 86400000) });
	const nodes = [node(1, 0.5), node(2, 3), node(2, 20), node(3, 40), node(4, 1)];

	assert.deepEqual(countByType(nodes), { clients: 1, repeaters: 2, roomServers: 1 });
	assert.equal(nodesInsertedSince(nodes, STATS_PERIOD_DAYS['24h'], now).length, 1);
	assert.equal(nodesInsertedSince(nodes, STATS_PERIOD_DAYS['7d'], now).length, 3);
	assert.equal(nodesInsertedSince(nodes, STATS_PERIOD_DAYS['30d'], now).length, 4);
});
