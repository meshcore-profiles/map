import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRadioValues, createRadioMatcher, formatRadioValue, radioValue, updateRadioSelection } from '../src/radio-filter-utils.js';

test('radio filters', () => {
	assert.equal(radioValue({ freq: 869.618 }, 'freq'), '869');
	assert.equal(radioValue({}, 'sf'), 'unknown');
	const match = createRadioMatcher({ freq: ['869'], sf: null, cr: null, bw: null });
	assert.equal(match({ freq: '869' }), true);
	assert.equal(match({ freq: '868' }), false);
	assert.equal(updateRadioSelection(['a'], new Set(['a', 'b']), 'b', true), null);
});

test('radio values are formatted and ordered the same everywhere', () => {
	assert.deepEqual(['freq', 'bw', 'sf', 'cr'].map(key => formatRadioValue(key, 8)), ['8 MHz', '8 kHz', 'SF8', 'CR8']);
	assert.deepEqual(['unknown', '10', '9'].sort(compareRadioValues), ['9', '10', 'unknown']);
});
