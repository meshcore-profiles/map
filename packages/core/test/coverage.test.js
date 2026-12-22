import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDWIDTHS, buildCoverageGrid, buildRayPoints, computeCoverage, computeLinkBudgetRangeM, computeSamplesPerRay, COVERAGE_DEFAULTS, GRID_SHADES, parseCoverageForm, planCoverage, RESOLUTION_LABEL_KEYS, RESOLUTIONS } from '../src/coverage.js';

test('computeCoverage: over flat terrain only the link budget limits the range', () => {
	const origin = { lat: 52, lng: 21 };
	const bearings = 8;
	const searchRangeM = 10000;
	const samplesPerRay = computeSamplesPerRay(searchRangeM, bearings);
	const points = buildRayPoints(origin, bearings, samplesPerRay, searchRangeM);
	assert.equal(points.length, bearings * samplesPerRay);

	const elevations = new Array(points.length + 1).fill(100);
	const rays = computeCoverage({ origin, elevations, bearings, samplesPerRay, searchRangeM, txHeight: 20, rxHeight: 2, freqMHz: 869, margin: 0, linkBudgetRangeM: 6000 });
	assert.equal(rays.length, bearings);
	for (const r of rays) assert.equal(r.opticalRange, 6000);
});

test('computeLinkBudgetRangeM grows with the power and with the spreading factor', () => {
	assert.ok(computeLinkBudgetRangeM(22, 869, 9, 250) > computeLinkBudgetRangeM(14, 869, 9, 250));
	assert.ok(computeLinkBudgetRangeM(22, 869, 12, 250) > computeLinkBudgetRangeM(22, 869, 7, 250));
});

test('buildCoverageGrid: cells only within range, darker closer to the transmitter, north and south symmetric', () => {
	const rayResults = Array.from({ length: 36 }, (_, i) => ({ bearingDeg: i * 10, opticalRange: 1000, fresnelRange: 1000 }));
	const { cells, items } = buildCoverageGrid({ rayResults, capM: 1000, linkBudgetRangeM: 1000, cellTargetM: 100 });

	assert.equal(cells, 20);
	assert.ok(items.length > 0 && items.every(item => item.level >= 0 && item.level < GRID_SHADES.length));
	assert.ok(!items.some(item => item.px === 0 && item.py === 0), 'the corner is out of range');

	const levelAt = (px, py) => items.find(item => item.px === px && item.py === py)?.level;
	assert.ok(levelAt(10, 10) > levelAt(10, 1), 'darker near the center than at the edge');
	assert.equal(levelAt(10, 1), levelAt(10, 18));

	const blocked = rayResults.map(ray => ({ ...ray, opticalRange: 0, fresnelRange: 0 }));
	assert.equal(buildCoverageGrid({ rayResults: blocked, capM: 1000, linkBudgetRangeM: 1000, cellTargetM: 100 }).items.length, 0);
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
