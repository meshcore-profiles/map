import { t } from './i18n.js';
import { initModal } from './modal.js';
import { initNodeSuggestions } from './node-suggest.js';
import { fitPoints } from './map-view.js';
import { copyText, createModalPicker, createPathLayer, formatDistance } from './pathtools.js';
import { readStoredJson, removeStored, writeStored } from './storage.js';
import { buildTerrainQuery } from '/core/links.js';
import { NEUTRALS, PALETTE } from '/core/colors.js';
import { haversineDistance } from '/core/geo.js';
import { describePoint, pointFromCoords, pointFromLink, pointFromNode, pointFromText } from '/core/points.js';
import { analyzeLineOfSight, clearanceAt, LOS_MIN_DISTANCE_M, LOS_SAMPLE_COUNT, sampleLine, tooCloseForSight } from '/core/los.js';
import { ELEVATION_PROVIDER, fetchElevations, requireFeature } from './elevation.js';


const getCssVar = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

const COLOR_TERRAIN = PALETTE.textMuted;
const COLOR_BORDER = 'rgba(148, 166, 204, 0.25)';
const COLOR_TEXT = NEUTRALS.text;
const COLOR_TEXT_MUTED = PALETTE.textMuted;
const COLOR_GREEN = PALETTE.green;
const COLOR_RED_BRIGHT = getCssVar('--red-bright', PALETTE.redBright);
const COLOR_RED = getCssVar('--red', PALETTE.red);
const COLOR_BLUE = PALETTE.blue;

const buildChartSvg = ({ samples, distances, total, elevA, elevB, obstructed }) => {
	const width = 640, height = 220;
	const padL = 34, padR = 14, padT = 16, padB = 30;
	const plotW = width - padL - padR;
	const plotH = height - padT - padB;

	const minElev = Math.min(...samples, elevA, elevB);
	const maxElev = Math.max(...samples, elevA, elevB);
	const span = Math.max(maxElev - minElev, 1);
	const yPad = span * 0.12;
	const lo = minElev - yPad, hi = maxElev + yPad;

	const x = d => padL + (d / total) * plotW;
	const y = e => padT + plotH - ((e - lo) / (hi - lo)) * plotH;

	const terrainPoints = samples.map((e, i) => `${x(distances[i]).toFixed(1)},${y(e).toFixed(1)}`).join(' ');
	const terrainArea = `${x(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${terrainPoints} ${x(total).toFixed(1)},${(padT + plotH).toFixed(1)}`;

	const sightColor = obstructed ? COLOR_RED_BRIGHT : COLOR_GREEN;

	const obstructionDots = samples.map((e, i) => {
		const d = distances[i];
		if (clearanceAt({ elevation: e, d, total, elevA, elevB }) >= 0) return '';
		return `<circle cx="${x(d).toFixed(1)}" cy="${y(e).toFixed(1)}" r="3.2" fill="${COLOR_RED_BRIGHT}" />`;
	}).join('');

	const gridLines = [0, 0.25, 0.5, 0.75, 1].map(frac => {
		const e = lo + (hi - lo) * frac;
		const yy = y(e).toFixed(1);
		return `<line x1="${padL}" y1="${yy}" x2="${padL + plotW}" y2="${yy}" stroke="${COLOR_BORDER}" stroke-width="1"/>` +
			`<text x="2" y="${Number(yy) + 4}" text-anchor="start" font-size="13" fill="${COLOR_TEXT_MUTED}" font-family="monospace">${Math.round(e)}</text>`;
	}).join('');

	return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${t('terrain:chartAriaLabel')}">
		${gridLines}
		<polygon points="${terrainArea}" fill="${COLOR_TERRAIN}" fill-opacity="0.18" stroke="${COLOR_TERRAIN}" stroke-width="1.5"/>
		<line x1="${x(0).toFixed(1)}" y1="${y(elevA).toFixed(1)}" x2="${x(total).toFixed(1)}" y2="${y(elevB).toFixed(1)}" stroke="${sightColor}" stroke-width="2.2" stroke-dasharray="5 4"/>
		${obstructionDots}
		<circle cx="${x(0).toFixed(1)}" cy="${y(elevA).toFixed(1)}" r="4.5" fill="${COLOR_BLUE}"/>
		<circle cx="${x(total).toFixed(1)}" cy="${y(elevB).toFixed(1)}" r="4.5" fill="${COLOR_RED}"/>
		<text x="${x(0).toFixed(1)}" y="${height - 6}" font-size="14" font-weight="700" fill="${COLOR_TEXT}" font-family="monospace">A</text>
		<text x="${x(total).toFixed(1)}" y="${height - 6}" font-size="14" font-weight="700" fill="${COLOR_TEXT}" font-family="monospace" text-anchor="end">B</text>
	</svg>`;
};

const STORAGE_KEY = 'terrainToolState';
const HEIGHTS_STORAGE_KEY = 'terrainToolHeights';

export const initTerrainTool = ({ map, overlays, setPicker, getNodes, showToast }) => {
	const modal = initModal('terrain-toggle', 'terrain-overlay');
	const titleEl = document.getElementById('terrain-title');
	const closeBtn = document.getElementById('terrain-close-btn');
	const inputA = document.getElementById('terrain-point-a-input');
	const inputB = document.getElementById('terrain-point-b-input');
	const pickBtnA = document.getElementById('terrain-pick-a-btn');
	const pickBtnB = document.getElementById('terrain-pick-b-btn');
	const heightAInput = document.getElementById('terrain-height-a');
	const heightBInput = document.getElementById('terrain-height-b');
	const analyzeBtn = document.getElementById('terrain-analyze-btn');
	const shareBtn = document.getElementById('terrain-share-btn');
	const clearBtn = document.getElementById('terrain-clear-btn');
	const resultEl = document.getElementById('terrain-result');

	const preview = createPathLayer({ map, overlays, id: 'terrain', color: PALETTE.amber });
	preview.hide();

	const points = { a: null, b: null };
	const picker = createModalPicker({ map, setPicker, modal });

	const isAvailable = () => requireFeature('terrain', showToast);

	new MutationObserver(() => {
		if (modal.overlay.hidden) {
			if (!picker.isActive()) preview.hide();
		} else {
			if (!isAvailable()) {
				modal.close();
				return;
			}

			preview.show();
			titleEl.textContent = t('terrain:titleWithSource', { source: ELEVATION_PROVIDER.label });
		}
	}).observe(modal.overlay, { attributes: true, attributeFilter: ['hidden'] });

	const inputs = { a: inputA, b: inputB };
	const pickBtns = { a: pickBtnA, b: pickBtnB };

	const syncPreview = () => {
		const pts = [];
		if (points.a) pts.push({ lat: points.a.lat, lng: points.a.lng, label: 'A' });
		if (points.b) pts.push({ lat: points.b.lat, lng: points.b.lng, label: 'B' });
		preview.setPoints(pts);
	};

	const updateShareButton = () => {
		shareBtn.hidden = !points.a || !points.b;
	};

	const otherPoint = key => points[key === 'a' ? 'b' : 'a'];

	const warnTooClose = () => showToast(t('terrain:errors.pointsTooClose'), { status: 'warning' });

	const setPoint = (key, point) => {
		if (tooCloseForSight(point, otherPoint(key))) return false;

		points[key] = point;
		inputs[key].value = describePoint(point);
		syncPreview();
		updateShareButton();
		return true;
	};

	const choosePoint = (key, point) => {
		const chosen = setPoint(key, point);
		if (!chosen) warnTooClose();

		return chosen;
	};

	const startPicking = key => picker.toggle(pickBtns[key], {
		onMap: latlng => choosePoint(key, pointFromCoords(latlng)),
		onNode: node => choosePoint(key, pointFromNode(node)),
	});

	pickBtnA.addEventListener('click', () => startPicking('a'));
	pickBtnB.addEventListener('click', () => startPicking('b'));

	const syncFromInput = key => {
		const point = pointFromText(inputs[key].value, getNodes());
		if (!point) return;

		// The typed text stays in the field, but it does not become a point.
		const clash = tooCloseForSight(point, otherPoint(key));
		if (clash) warnTooClose();

		points[key] = clash ? null : point;
		syncPreview();
		updateShareButton();
	};

	// Resolved when the field is committed, not per keystroke: the first digits of a coordinate would match some node by its key.
	for (const key of ['a', 'b']) {
		inputs[key].addEventListener('change', () => {
			syncFromInput(key);
			if (points[key]?.label) inputs[key].value = points[key].label;
		});

		initNodeSuggestions({ input: inputs[key], anchor: inputs[key].closest('.tool-point'), getNodes, exclude: node => tooCloseForSight(pointFromNode(node), otherPoint(key)), onSelect: node => choosePoint(key, pointFromNode(node)) });
	}

	const saveHeights = () => {
		writeStored(HEIGHTS_STORAGE_KEY, JSON.stringify({ heightA: heightAInput.value, heightB: heightBInput.value }));
	};

	const restoreHeights = () => {
		const saved = readStoredJson(HEIGHTS_STORAGE_KEY);
		if (!saved) return;

		if (saved.heightA) heightAInput.value = saved.heightA;
		if (saved.heightB) heightBInput.value = saved.heightB;
	};

	heightAInput.addEventListener('change', saveHeights);
	heightBInput.addEventListener('change', saveHeights);
	restoreHeights();

	const reset = () => {
		picker.stop();
		points.a = null;
		points.b = null;
		inputA.value = '';
		inputB.value = '';
		preview.clear();
		resultEl.hidden = true;
		resultEl.innerHTML = '';
		removeStored(STORAGE_KEY);
		updateShareButton();
	};

	clearBtn.addEventListener('click', reset);

	const saveState = () => {
		if (!points.a && !points.b) {
			removeStored(STORAGE_KEY);
			return;
		}

		writeStored(STORAGE_KEY, JSON.stringify({ a: points.a, b: points.b }));
	};

	const restoreState = () => {
		const saved = readStoredJson(STORAGE_KEY);
		if (!saved) return;

		if (saved.a) setPoint('a', saved.a);
		if (saved.b) setPoint('b', saved.b);
	};

	restoreState();
	updateShareButton();

	const analyze = async () => {
		if (!points.a || !points.b) {
			showToast(t('terrain:errors.selectBothPoints'), { status: 'warning' });
			return;
		}

		if (!isAvailable()) return;

		const heightA = Number(heightAInput.value) || 0;
		const heightB = Number(heightBInput.value) || 0;
		// The points can change while the elevations load; the result belongs to what was asked for.
		const { a, b } = points;
		const total = haversineDistance(a, b);
		if (total < LOS_MIN_DISTANCE_M) {
			warnTooClose();
			return;
		}

		analyzeBtn.disabled = true;
		const loadingToast = showToast(t('common:elevation.loading'), { duration: 0, status: 'loading' });

		try {
			const samplePoints = sampleLine(a, b, LOS_SAMPLE_COUNT);
			const elevations = await fetchElevations(samplePoints);
			if (a !== points.a || b !== points.b) {
				loadingToast.remove();
				return;
			}

			const { distances, elevA, elevB, obstructed, worstClearance } = analyzeLineOfSight({ pointA: a, samplePoints, elevations, heightA, heightB });

			const chartSvg = buildChartSvg({ samples: elevations, distances, total, elevA, elevB, obstructed });

			resultEl.innerHTML = `
				<div class="tool-stats">
					<div class="tool-stat">
						<span class="tool-stat-label">${t('terrain:result.distance')}</span>
						<span class="tool-stat-value">${formatDistance(total)}</span>
					</div>
					<div class="tool-stat">
						<span class="tool-stat-label">${t('terrain:result.lineOfSight')}</span>
						<span class="tool-stat-value ${obstructed ? 'status-blocked' : 'status-ok'}">${obstructed ? t('terrain:result.blocked') : t('terrain:result.clear')}</span>
					</div>
					<div class="tool-stat">
						<span class="tool-stat-label">${t('terrain:result.smallestClearance')}</span>
						<span class="tool-stat-value">${Math.round(worstClearance)} m</span>
					</div>
				</div>
				<div class="terrain-chart-wrap">${chartSvg}</div>
			`;
			resultEl.hidden = false;

			loadingToast.remove();
		} catch (err) {
			console.error('Failed to run terrain analysis:', err);
			loadingToast.remove();
			showToast(t('common:elevation.failed'), { status: 'error' });
		} finally {
			analyzeBtn.disabled = false;
		}
	};

	analyzeBtn.addEventListener('click', analyze);

	const closeAndSave = () => {
		picker.stop();
		preview.hide();
		saveState();
		modal.close();
	};

	closeBtn.addEventListener('click', closeAndSave);

	shareBtn.addEventListener('click', () => {
		if (!points.a || !points.b) return;

		void copyText(`${location.origin}${location.pathname}?${buildTerrainQuery([points.a, points.b], [heightAInput.value, heightBInput.value])}`, showToast);
	});

	const loadFromUrlState = ({ a: pointA, b: pointB, heightA, heightB }) => {
		// The link replaces both points, so neither is checked against what was there before.
		points.a = null;
		points.b = null;
		inputA.value = '';
		inputB.value = '';
		setPoint('a', pointFromLink(pointA, getNodes()));
		setPoint('b', pointFromLink(pointB, getNodes()));
		if (heightA !== null) heightAInput.value = heightA;
		if (heightB !== null) heightBInput.value = heightB;
		modal.open();
		fitPoints(map, [pointA, pointB]);
	};

	const profileTo = point => {
		if (choosePoint('b', point)) void analyze();
	};

	// A new profile: the other end is picked on the map next.
	const startAt = point => {
		if (!isAvailable()) return;

		reset();
		setPoint('a', point);
		preview.show();
		picker.toggle(pickBtns.b, { onMap: latlng => profileTo(pointFromCoords(latlng)), onNode: node => profileTo(pointFromNode(node)) });
		showToast(t('terrain:pickEnd'), { status: 'info' });
	};

	const endAt = point => {
		if (!isAvailable()) return;

		modal.open();
		profileTo(point);
	};

	return { ...modal, close: closeAndSave, loadFromUrlState, startAt, endAt, hasStart: () => points.a !== null };
};
