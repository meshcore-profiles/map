import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAppVersion } from '../src/version.js';

test('the version carries its release date as build metadata', () => {
	assert.deepEqual(parseAppVersion('0.13.0+20261116'), { version: '0.13.0', date: '2026-11-16' });
	assert.deepEqual(parseAppVersion('0.13.0'), { version: '0.13.0', date: null });
	assert.deepEqual(parseAppVersion('1.2.3+20261399'), { version: '1.2.3', date: null });
	assert.deepEqual(parseAppVersion('1.2.3+abc'), { version: '1.2.3', date: null });
	assert.deepEqual(parseAppVersion(undefined), { version: '', date: null });
});
