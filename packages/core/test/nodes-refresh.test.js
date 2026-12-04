import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSuspiciouslySmall, needsNodesRefresh, NODES_MAX_AGE_MS, NODES_RETRY_AFTER_MS } from '../src/nodes-refresh.js';

const NOW = Date.parse('2026-12-04T12:00:00Z');

test('a saved node set is downloaded again only once it is old enough for its region', () => {
	for (const region of ['pl', 'all']) {
		assert.equal(needsNodesRefresh({ region, fetchedAt: NOW - NODES_MAX_AGE_MS[region] + 1, now: NOW }), false);
		assert.equal(needsNodesRefresh({ region, fetchedAt: NOW - NODES_MAX_AGE_MS[region], now: NOW }), true);
	}

	assert.equal(needsNodesRefresh({ region: 'all', fetchedAt: NOW - NODES_MAX_AGE_MS.pl, now: NOW }), false);
	assert.equal(needsNodesRefresh({ region: 'pl', fetchedAt: NOW + 1000, now: NOW }), true);
});

test('a node set that lost most of the saved one is suspicious', () => {
	assert.equal(isSuspiciouslySmall(100, 76000), true);
	assert.equal(isSuspiciouslySmall(50, 100), false);
	assert.equal(isSuspiciouslySmall(49, 100), true);
	assert.equal(isSuspiciouslySmall(10, 0), false);
});

test('a failed download of a node set is not retried right away', () => {
	const stale = { region: 'pl', fetchedAt: NOW - NODES_MAX_AGE_MS.pl, now: NOW };

	assert.equal(needsNodesRefresh({ ...stale, failedAt: NOW - 1000 }), false);
	assert.equal(needsNodesRefresh({ ...stale, failedAt: NOW - NODES_RETRY_AFTER_MS }), true);
	assert.equal(needsNodesRefresh({ ...stale, failedAt: NOW + 1000 }), true);
});
