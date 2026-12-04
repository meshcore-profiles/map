import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basemapItemState } from '../src/basemaps.js';
import { BANDWIDTHS, COVERAGE_DEFAULTS, parseCoverageForm, planCoverage, RESOLUTION_LABEL_KEYS, RESOLUTIONS } from '../src/coverage.js';
import { ELEVATION_SOURCES, normalizeElevationSource } from '../src/elevation-providers.js';
import { localizeMapStyle } from '../src/map-language.js';
import { MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel } from '../src/measure.js';
import { radioPresetName } from '../src/presets.js';

test('coverage defaults are among the offered choices', () => {
	assert.ok(BANDWIDTHS.includes(COVERAGE_DEFAULTS.bw));
	assert.deepEqual(Object.keys(RESOLUTION_LABEL_KEYS), Object.keys(RESOLUTIONS));
	assert.ok(COVERAGE_DEFAULTS.resolution in RESOLUTIONS);
});

test('an empty coverage form falls back to the defaults, but keeps a missing frequency visible', () => {
	const parsed = parseCoverageForm({ freq: '', sf: '', bw: '', txHeight: '', erp: 'x' });
	assert.deepEqual(parsed, { freqMHz: 0, txHeight: 0, rxHeight: 0, margin: 0, erpDbm: 0, sf: COVERAGE_DEFAULTS.sf, bwKHz: COVERAGE_DEFAULTS.bw });

	const plan = planCoverage({ erp: '27', freq: '', resolution: 'nonsense' });
	assert.equal(plan.bearings, RESOLUTIONS.high);
	assert.equal(plan.totalPoints, plan.bearings * plan.samplesPerRay + 1);
	assert.ok(plan.linkBudgetRangeM > 0);
});

test('unknown elevation sources fall back to the default', () => {
	assert.equal(normalizeElevationSource('open-meteo'), 'open-meteo');
	assert.equal(normalizeElevationSource('nonsense'), ELEVATION_SOURCES[0].id);
});

test('measurement point labels follow the mode and fall back to the name', () => {
	const point = { key: 'abcdef0123456789abcdef', name: 'Node', fallback: 'Point 1' };
	assert.equal(measurePointLabel({ ...point, mode: 'name' }), 'Node');
	assert.equal(measurePointLabel({ ...point, mode: '2' }), 'abcd');
	assert.equal(measurePointLabel({ mode: '2', name: '', fallback: 'Point 1' }), 'Point 1');
	assert.ok(MEASURE_LABEL_MODES.every(mode => !measureLabelModeKey(mode).endsWith('undefined')));
});

test('radio preset names', () => {
	const t = key => key;
	const presets = [{ name: 'EU', params: { freq: 869.618, sf: 8, bw: 62.5 } }];
	assert.equal(radioPresetName(presets, { freq: 869.618, sf: 8, bw: 62.5 }, t), 'EU');
	assert.equal(radioPresetName(presets, { freq: 915, sf: 8, bw: 62.5 }, t), 'map:customPreset');
	assert.equal(radioPresetName(presets, {}, t), 'map:noRadioData');
});

test('map labels are localized in a copy of the style', () => {
	const style = { layers: [{ id: 'a', layout: { 'text-field': '{name:latin}' } }, { id: 'b', layout: { 'text-field': ['get', 'name'] } }, { id: 'c' }] };
	const original = structuredClone(style);
	const localized = localizeMapStyle(style, 'pl');

	assert.deepEqual(style, original);
	assert.deepEqual(localized.layers[0].layout['text-field'], ['coalesce', ['get', 'name:pl'], ['get', 'name_pl'], ['get', 'name'], '']);
	assert.deepEqual(localized.layers[1].layout['text-field'], ['coalesce', ['get', 'name:pl'], ['get', 'name_pl'], ['get', 'name']]);
	assert.equal(localized.layers[2], style.layers[2]);
	assert.equal(localizeMapStyle(style, 'local'), style);
});

test('a replacement map is marked, not selected', () => {
	const view = { wanted: 'A', active: 'B', usingFallback: true, followsDefault: false };
	assert.deepEqual(basemapItemState('A', view, { A: {} }), { current: true, failed: true, shownInstead: false });
	assert.deepEqual(basemapItemState('B', view, { A: {} }), { current: false, failed: false, shownInstead: true });
});
