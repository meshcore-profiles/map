import test from 'node:test';
import assert from 'node:assert/strict';
import getForbiddenMaps from '../utils/forbiddenMaps.js';

const from = headers => getForbiddenMaps({ get: name => headers[name] });
const EMBARGO = ['CartoDB Dark', 'CartoDB Positron', 'Esri Hybrid', 'MapTiler Hybrid'];

test('maps are forbidden by the country Cloudflare reports', () => {
	assert.deepEqual(from({}), []);
	assert.deepEqual(from({ 'cf-ipcountry': 'PL' }), []);
	assert.deepEqual(from({ 'cf-ipcountry': 'XX' }), []);
	assert.deepEqual(from({ 'cf-ipcountry': 'RU' }), ['Esri Hybrid']);
	assert.deepEqual(from({ 'cf-ipcountry': 'IR' }).sort(), EMBARGO);
});

test('a region is matched only within its country', () => {
	assert.deepEqual(from({ 'cf-ipcountry': 'UA' }), []);
	assert.deepEqual(from({ 'cf-ipcountry': 'UA', 'cf-region-code': '30' }), []);
	assert.deepEqual(from({ 'cf-ipcountry': 'UA', 'cf-region-code': '43' }).sort(), EMBARGO);
	assert.deepEqual(from({ 'cf-ipcountry': 'UA', 'cf-region-code': 'UA-43' }).sort(), EMBARGO);
	assert.deepEqual(from({ 'cf-ipcountry': 'PL', 'cf-region-code': '14' }), []);
});
