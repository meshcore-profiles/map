import test from 'node:test';
import assert from 'node:assert/strict';
import { findPreset, radioPresetName } from '../src/radio-preset-utils.js';

test('a preset is found by frequency, spreading factor and bandwidth, whatever the coding rate', () => {
	const presets = [{ name: 'EU', params: { freq: 869.618, sf: 8, bw: 62.5, cr: 8 } }];
	assert.equal(findPreset(presets, { freq: 869.618, sf: 8, bw: 62.5, cr: 5 })?.name, 'EU');
	assert.equal(findPreset(presets, { freq: 869.618, sf: 9, bw: 62.5 }), undefined);
});

test('radio preset names', () => {
	const t = key => key;
	const presets = [{ name: 'EU', params: { freq: 869.618, sf: 8, bw: 62.5 } }];
	assert.equal(radioPresetName(presets, { freq: 869.618, sf: 8, bw: 62.5 }, t), 'EU');
	assert.equal(radioPresetName(presets, { freq: 915, sf: 8, bw: 62.5 }, t), 'node:preset.custom');
	assert.equal(radioPresetName(presets, {}, t), 'node:preset.noData');
});
