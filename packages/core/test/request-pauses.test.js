import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequestPauses, retryAfterMs } from '../src/request-pauses.js';

const NOW = Date.parse('2026-12-24T12:00:00Z');

test('Retry-After is read as seconds or a date, with a default for anything else', () => {
	assert.equal(retryAfterMs('120', NOW), 120_000);
	assert.equal(retryAfterMs('Thu, 24 Dec 2026 12:05:00 GMT', NOW), 300_000);
	assert.equal(retryAfterMs('Thu, 24 Dec 2026 11:00:00 GMT', NOW), 0);
	for (const value of [null, undefined, '', 'soon']) assert.equal(retryAfterMs(value, NOW), 60_000);
});

test('a provider that limits requests is left alone until the time it gave', () => {
	const pauses = createRequestPauses();
	pauses.pause('https://tiles.example.org/light/style.json', '120', NOW);

	assert.equal(pauses.isPaused('https://tiles.example.org/dark/style.json', NOW + 119_000), true);
	assert.equal(pauses.isPaused('https://tiles.example.org/dark/style.json', NOW + 120_000), false);
	assert.equal(pauses.isPaused('https://other.example.org/style.json', NOW), false);
});

test('the limit of one API key does not hold back another', () => {
	const pauses = createRequestPauses();
	pauses.pause('https://api.example.org/style.json?key=shared', '120', NOW);

	assert.equal(pauses.isPaused('https://api.example.org/style.json?key=shared', NOW), true);
	assert.equal(pauses.isPaused('https://api.example.org/style.json?key=own', NOW), false);
});
