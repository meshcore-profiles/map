import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getNodeStatus } from '../../../global/utils/nodeStats.js';
import { runWithTimeout } from '../src/abort.js';
import { basemapItemState } from '../src/basemaps.js';
import { BANDWIDTHS, COVERAGE_DEFAULTS, parseCoverageForm, planCoverage, RESOLUTION_LABEL_KEYS, RESOLUTIONS } from '../src/coverage.js';
import { ELEVATION_SOURCES, normalizeElevationSource } from '../src/elevation-providers.js';
import { buildCoverageQuery, buildMeasureQuery, buildTerrainQuery, parseMapLink } from '../src/links.js';
import { localizeMapStyle } from '../src/map-language.js';
import { MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel } from '../src/measure.js';
import { createStatusThresholds, localDayRange, MS_PER_DAY, nodesInsertedBetween, prepareNode } from '../src/nodes.js';
import { radioPresetName } from '../src/presets.js';
import { compareRadioValues, formatRadioValue } from '../src/radio-filter-utils.js';

test('shared links: what the tools put into an address is read back', () => {
	const a = { lat: 50.1, lng: 19.1 };
	const b = { lat: 50.2, lng: 19.2 };
	const read = query => parseMapLink(`https://map.meshcoreprofiles.com/?${query}`);

	assert.deepEqual(read(buildMeasureQuery([a, b])), { measure: [a, b] });
	assert.deepEqual(read(buildTerrainQuery([a, b], ['7', '0'])), { terrain: { a, b, heightA: 7, heightB: 0 } });

	const form = { txHeight: '7', rxHeight: '2', freq: '869.618', resolution: 'high', margin: '7', erp: '27', sf: '8', bw: '62.5' };
	assert.deepEqual(read(buildCoverageQuery(a, form)), { coverage: { origin: a, form } });
	assert.deepEqual(read('coverage=50.1,19.1,,x'), { coverage: { origin: a, form: {} } });
	assert.equal(read('terrain=50.1,19.1,7'), null);
	assert.equal(read('measure=999,0;abc'), null);
});

test('shared links: filters, the nodes of a profile and a view can come together', () => {
	const key = 'c'.repeat(64);
	const link = parseMapLink(`https://x.test/?lat=50&lon=19&types=2&region=pl&nodes=${key},bad&profile=Ala`);

	assert.deepEqual(link.view, { lat: 50, lon: 19, zoom: null });
	assert.deepEqual([link.filters.nodeFilter, link.filters.region], [['2'], 'pl']);
	assert.deepEqual(link.preview, { keys: [key], owner: 'Ala' });
});

test('node statuses of the shared server code and of core use the same thresholds', () => {
	const now = Date.now();
	for (const days of [1, 4.9, 5.1, 9.9, 10.1, 19.9, 20.1]) {
		const updated = new Date(now - days * MS_PER_DAY).toISOString();
		const node = prepareNode({ s: 'u', ud: updated, la: updated, id: updated, lat: 0, lon: 0, p: {} }, createStatusThresholds(now));
		assert.equal(node.status, getNodeStatus({ s: 'u', ud: updated }), `${days} days`);
	}
});

test('a day range counts both days whole and leaves an unfinished side open', () => {
	assert.deepEqual(localDayRange('', '2026-1'), { from: -Infinity, to: Infinity });

	const nodes = ['2026-01-01T00:00:00', '2026-01-02T23:59:59', '2026-01-03T00:00:00'].map(text => ({ insertDate: new Date(text) }));
	assert.deepEqual(nodesInsertedBetween(nodes, localDayRange('2026-01-01', '2026-01-02')), [nodes[1], nodes[0]]);
});

test('radio values are formatted and ordered the same everywhere', () => {
	assert.deepEqual(['freq', 'bw', 'sf', 'cr'].map(key => formatRadioValue(key, 8)), ['8 MHz', '8 kHz', 'SF8', 'CR8']);
	assert.deepEqual(['unknown', '10', '9'].sort(compareRadioValues), ['9', '10', 'unknown']);
});

test('runWithTimeout aborts a stalled task and follows the caller', async () => {
	const stalled = signal => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
	await assert.rejects(() => runWithTimeout(stalled, { timeoutMs: 5 }), /aborted/);

	const controller = new AbortController();
	const pending = runWithTimeout(stalled, { timeoutMs: 10000, signal: controller.signal });
	controller.abort();
	await assert.rejects(() => pending, /aborted/);
});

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
