import { destinationPoint, curvatureDrop } from './geo.js';
import { DEFAULT_ANTENNA_HEIGHTS } from './los.js';

const SPEED_OF_LIGHT = 299792458;
const FRESNEL_CLEARANCE_FACTOR = 0.6;
export const MAX_RANGE_M = 30000;
export const RESOLUTIONS = { fast: 36, standard: 72, high: 144 };
export const RESOLUTION_LABEL_KEYS = { fast: 'coverage:resolution.fast', standard: 'coverage:resolution.standard', high: 'coverage:resolution.high' };
// LoRa channel bandwidths in kHz.
export const BANDWIDTHS = [7.8, 10.4, 15.6, 20.8, 31.25, 41.7, 62.5, 125, 250, 500];
// What the form starts with (a region's radio preset replaces freq, sf and bw once loaded).
export const COVERAGE_DEFAULTS = { txHeight: DEFAULT_ANTENNA_HEIGHTS.a, rxHeight: DEFAULT_ANTENNA_HEIGHTS.b, margin: 7, erp: 27, freq: 869.618, sf: 8, bw: 62.5, resolution: 'high' };

const MAX_TOTAL_POINTS = 9000;
const SAMPLE_SPACING_TARGET = 300;
const MIN_SAMPLES_PER_RAY = 20;
const MAX_SAMPLES_PER_RAY = 60;

// Approximate LoRa (SX127x/SX126x-class) receiver sensitivity at BW=125kHz, from common
// Semtech datasheet figures. Scaled to other bandwidths via the noise-bandwidth relationship.
// No confirmed SF5 figure (SX126x-only, not in the SX127x table this is based on, and no
// MeshCore preset actually uses it) - falls back to SF6 as the closest known value.
const SENSITIVITY_125K_DBM = { 6: -118, 7: -123, 8: -126, 9: -129, 10: -132, 11: -133, 12: -136 };
const LINK_FADE_MARGIN_DB = 10;

export const computeSamplesPerRay = (rangeM, bearings) => {
	let samples = Math.min(MAX_SAMPLES_PER_RAY, Math.max(MIN_SAMPLES_PER_RAY, Math.round(rangeM / SAMPLE_SPACING_TARGET)));
	if (bearings * samples > MAX_TOTAL_POINTS) samples = Math.max(MIN_SAMPLES_PER_RAY, Math.floor(MAX_TOTAL_POINTS / bearings));
	return samples;
};

// Free-space path loss + LoRa sensitivity budget -> a single max range (same in every
// direction, since it does not depend on terrain). The per-bearing terrain range is then
// capped by this, so the result reflects whichever limit is tighter.
export const computeLinkBudgetRangeM = (erpDbm, freqMHz, sf, bwKHz) => {
	const sensitivity125 = SENSITIVITY_125K_DBM[sf] ?? SENSITIVITY_125K_DBM[6];
	const sensitivity = sensitivity125 + 10 * Math.log10((bwKHz * 1000) / 125000);
	const budgetDb = erpDbm - sensitivity - LINK_FADE_MARGIN_DB;
	const rangeKm = 10 ** ((budgetDb - 20 * Math.log10(freqMHz) - 32.44) / 20);
	return Math.max(0, rangeKm * 1000);
};

// Form values (strings) as numbers. An empty or unreadable height, margin or power counts as 0, an empty SF or bandwidth as the default one;
// freqMHz is returned as typed, so the form can refuse to compute without it.
export const parseCoverageForm = form => ({
	freqMHz: Number(form.freq),
	txHeight: Number(form.txHeight) || 0,
	rxHeight: Number(form.rxHeight) || 0,
	margin: Number(form.margin) || 0,
	erpDbm: Number(form.erp) || 0,
	sf: Number(form.sf) || COVERAGE_DEFAULTS.sf,
	bwKHz: Number(form.bw) || COVERAGE_DEFAULTS.bw,
});

// What a computation with this form involves: the link budget range, how far the rays reach and how densely they are sampled.
export const planCoverage = form => {
	const { erpDbm, freqMHz, sf, bwKHz } = parseCoverageForm(form);
	const linkBudgetRangeM = computeLinkBudgetRangeM(erpDbm, freqMHz || COVERAGE_DEFAULTS.freq, sf, bwKHz);
	const searchRangeM = Math.min(MAX_RANGE_M, linkBudgetRangeM);
	const bearings = RESOLUTIONS[form.resolution] ?? RESOLUTIONS.high;
	const samplesPerRay = computeSamplesPerRay(searchRangeM, bearings);

	return { linkBudgetRangeM, searchRangeM, bearings, samplesPerRay, totalPoints: bearings * samplesPerRay + 1 };
};

export const buildRayPoints = (origin, bearings, samplesPerRay, searchRangeM) => {
	const points = [];
	const step = 360 / bearings;
	for (let b = 0; b < bearings; b++) {
		for (let i = 1; i <= samplesPerRay; i++) points.push(destinationPoint(origin, b * step, (i / samplesPerRay) * searchRangeM));
	}

	return points;
};

const computeRayRanges = (elevations, base, samplesPerRay, distances, elevA, rxHeight, lambda, margin, linkBudgetRangeM) => {
	let opticalStopped = false, fresnelStopped = false;
	let opticalRange = distances[samplesPerRay - 1];
	let fresnelRange = distances[samplesPerRay - 1];

	for (let i = 0; i < samplesPerRay && (!opticalStopped || !fresnelStopped); i++) {
		const total = distances[i];
		const elevB = elevations[base + i] + rxHeight;

		let opticalOkHere = true, fresnelOkHere = true;
		for (let j = 0; j < i; j++) {
			const dj = distances[j];
			const sightAt = elevA + (elevB - elevA) * (dj / total);
			const drop = curvatureDrop(dj, total);
			const clearance = sightAt - drop - elevations[base + j] + margin;

			if (clearance < 0) {
				opticalOkHere = false;
				fresnelOkHere = false;
				break;
			}

			const required = FRESNEL_CLEARANCE_FACTOR * Math.sqrt(lambda * dj * (total - dj) / total);
			if (clearance < required) fresnelOkHere = false;
		}

		if (!opticalStopped) {
			if (opticalOkHere) { opticalRange = total; }
			else { opticalStopped = true; opticalRange = i > 0 ? distances[i - 1] : 0; }
		}
		if (!fresnelStopped) {
			if (fresnelOkHere) { fresnelRange = total; }
			else { fresnelStopped = true; fresnelRange = i > 0 ? distances[i - 1] : 0; }
		}
	}

	return {
		opticalRange: Math.min(opticalRange, linkBudgetRangeM),
		fresnelRange: Math.min(fresnelRange, linkBudgetRangeM),
	};
};

// elevations[0] is the origin point, followed by the rays (bearings * samplesPerRay) in the order produced by buildRayPoints.
export const computeCoverage = ({ origin, elevations, bearings, samplesPerRay, searchRangeM, txHeight, rxHeight, freqMHz, margin, linkBudgetRangeM }) => {
	const bearingStep = 360 / bearings;
	const elevA = elevations[0] + txHeight;
	const lambda = SPEED_OF_LIGHT / (freqMHz * 1e6);
	const distances = Array.from({ length: samplesPerRay }, (_, i) => ((i + 1) / samplesPerRay) * searchRangeM);

	const rayResults = [];
	for (let b = 0; b < bearings; b++) {
		const { opticalRange, fresnelRange } = computeRayRanges(elevations, 1 + b * samplesPerRay, samplesPerRay, distances, elevA, rxHeight, lambda, margin, linkBudgetRangeM);
		const bearingDeg = b * bearingStep;
		rayResults.push({
			bearingDeg,
			opticalRange,
			fresnelRange,
			opticalPoint: destinationPoint(origin, bearingDeg, opticalRange),
			fresnelPoint: destinationPoint(origin, bearingDeg, fresnelRange),
		});
	}

	return rayResults;
};

// Maximum, average and minimum of the ranges of all directions, and how many reach the cap.
export const summarizeRanges = (ranges, capM) => ({
	max: Math.max(...ranges),
	avg: ranges.reduce((sum, range) => sum + range, 0) / ranges.length,
	min: Math.min(...ranges),
	clear: ranges.filter(range => range >= capM - 1).length,
	count: ranges.length,
});

// The edges of the square the coverage grid covers.
export const coverageBounds = (origin, capM) => ({
	north: destinationPoint(origin, 0, capM).lat,
	south: destinationPoint(origin, 180, capM).lat,
	west: destinationPoint(origin, 270, capM).lng,
	east: destinationPoint(origin, 90, capM).lng,
});

// Lightest to darkest - the darker the tile, the higher the chance of reception.
export const GRID_SHADES = ['#d4f3b2', '#a9e6a0', '#7fd68f', '#58c47f', '#38ad6f', '#259460', '#167a50', '#0b5f3f'];
const GRID_ALPHA_MIN = 0.3;
const GRID_ALPHA_MAX = 0.85;
const GRID_FULL_MARGIN_DB = 60;
const GRID_MIN_SCORE = 0.06;

export const gridAlpha = level => GRID_ALPHA_MIN + (GRID_ALPHA_MAX - GRID_ALPHA_MIN) * (level / (GRID_SHADES.length - 1));

// Reception chance on a square grid around the origin (side = 2 * capM), as a shade level (index into GRID_SHADES) per cell.
// Cell ranges are interpolated between the two nearest rays, so cells between rays are estimates.
// Returns { cells, items: [{ px, py, level }] }; py = 0 is the northern row, px = 0 the western column.
export const buildCoverageGrid = ({ rayResults, capM, linkBudgetRangeM, cellTargetM = 90, maxCells = 560 }) => {
	const bearings = rayResults.length;
	const cells = Math.min(maxCells, Math.ceil((capM * 2) / cellTargetM));
	const cellM = (capM * 2) / cells;
	const bearingStep = 360 / bearings;
	const items = [];

	for (let py = 0; py < cells; py++) {
		for (let px = 0; px < cells; px++) {
			const dx = (px + 0.5 - cells / 2) * cellM;
			const dy = (cells / 2 - py - 0.5) * cellM;
			const dist = Math.hypot(dx, dy);
			if (dist > capM) continue;

			const position = (((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360) / bearingStep;
			const lower = Math.floor(position);
			const frac = position - lower;
			const a = rayResults[lower % bearings], b = rayResults[(lower + 1) % bearings];
			const fresnelRange = a.fresnelRange * (1 - frac) + b.fresnelRange * frac;
			const opticalRange = a.opticalRange * (1 - frac) + b.opticalRange * frac;

			const terrainFactor = dist <= fresnelRange ? 1 : dist <= opticalRange ? 0.5 : 0;
			if (!terrainFactor) continue;

			// Link margin left over at this distance (free-space loss only), so the shade fades smoothly with distance.
			const marginDb = 20 * Math.log10(linkBudgetRangeM / Math.max(dist, 1));
			const score = Math.max(GRID_MIN_SCORE, terrainFactor * Math.min(1, Math.max(0, marginDb) / GRID_FULL_MARGIN_DB));
			items.push({ px, py, level: Math.min(GRID_SHADES.length - 1, Math.floor(score * GRID_SHADES.length)) });
		}
	}

	return { cells, items };
};
