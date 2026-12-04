import { t } from './i18n.js';
import { copyText, createPathLayer, formatDistance } from './pathtools.js';
import { readStored, readStoredJson, removeStored, writeStored } from './storage.js';
import { buildMeasureQuery } from '/core/links.js';
import { PALETTE } from '/core/colors.js';
import { pointFromCoords, pointFromLink, pointFromNode } from '/core/points.js';
import { MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel } from '/core/measure.js';

const STORAGE_KEY = 'measureToolPoints';
const LABEL_MODE_STORAGE_KEY = 'measureLabelMode';
const POINT_HIT_RADIUS_PX = 14;

const loadSavedPoints = () => {
	const raw = readStoredJson(STORAGE_KEY);
	// Points saved by earlier versions call the node's key "nodeKey".
	return Array.isArray(raw) ? raw.map(({ nodeKey, ...point }) => nodeKey ? { ...point, key: nodeKey } : point) : [];
};

export const initMeasureTool = ({ map, setPicker, escapeHtml, getNodes, showToast }) => {
	const toggle = document.getElementById('measure-toggle');
	const panel = document.getElementById('measure-panel');
	const closeBtn = document.getElementById('measure-close-btn');
	const listEl = document.getElementById('measure-list');
	const totalEl = document.getElementById('measure-total');
	const undoBtn = document.getElementById('measure-undo-btn');
	const clearBtn = document.getElementById('measure-clear-btn');
	const labelModeBtn = document.getElementById('measure-label-mode-btn');
	const shareBtn = document.getElementById('measure-share-btn');

	const path = createPathLayer({ map, color: PALETTE.blue });
	let active = false;
	let clearPicker = null;
	const savedLabelMode = readStored(LABEL_MODE_STORAGE_KEY);
	let labelMode = savedLabelMode === 'bytes' ? '2' : MEASURE_LABEL_MODES.includes(savedLabelMode) ? savedLabelMode : 'name';
	let shareUrl = '';

	const getPointLabel = (point, fallback) => measurePointLabel({ mode: labelMode, key: point.key, name: point.label, fallback });

	const renderList = () => {
		const segments = path.getSegments();
		const points = path.getPoints();

		if (segments.length) {
			listEl.innerHTML = segments.map((s, i) => `
				<li>
					<span>${i + 1}. ${escapeHtml(getPointLabel(s.from, t('common:pointFallback', { n: i + 1 })))} → ${escapeHtml(getPointLabel(s.to, t('common:pointFallback', { n: i + 2 })))}</span>
					<b>${formatDistance(s.distance)}</b>
				</li>
			`).join('');
		} else if (points.length === 1) {
			listEl.innerHTML = `<li class="tool-panel-empty">${t('measure:selectSecondPoint')}</li>`;
		} else {
			listEl.innerHTML = `<li class="tool-panel-empty">${t('measure:noPointsSelected')}</li>`;
		}

		totalEl.textContent = formatDistance(path.getTotalDistance(segments));
		undoBtn.hidden = points.length === 0;
		shareBtn.hidden = points.length === 0;

		shareUrl = points.length ? `${location.origin}${location.pathname}?${buildMeasureQuery(points)}` : '';
	};

	const savePoints = () => {
		const points = path.getPoints();
		if (points.length) writeStored(STORAGE_KEY, JSON.stringify(points));
		else removeStored(STORAGE_KEY);
	};

	const findPointNear = (lat, lng) => {
		const clickPx = map.latLngToContainerPoint([lat, lng]);
		return path.getPoints().findIndex(p => clickPx.distanceTo(map.latLngToContainerPoint([p.lat, p.lng])) <= POINT_HIT_RADIUS_PX);
	};

	const toggleOrAddPoint = point => {
		const existingIndex = findPointNear(point.lat, point.lng);

		if (existingIndex !== -1) path.setPoints(path.getPoints().filter((_, i) => i !== existingIndex));
		else path.addPoint(point);

		renderList();
	};

	const setActive = value => {
		active = value;
		toggle.classList.toggle('active', active);
		panel.hidden = !active;
		map.getContainer().classList.toggle('measure-cursor', active);

		if (active) {
			path.show();
			clearPicker = setPicker({
				onMap: latlng => toggleOrAddPoint(pointFromCoords(latlng)),
				onNode: node => toggleOrAddPoint(pointFromNode(node)),
			});
		} else {
			clearPicker?.();
			clearPicker = null;
			savePoints();
			path.hide();
		}
	};

	toggle.addEventListener('click', () => setActive(!active));
	closeBtn.addEventListener('click', () => setActive(false));

	undoBtn.addEventListener('click', () => {
		path.removeLastPoint();
		renderList();
	});

	clearBtn.addEventListener('click', () => {
		path.clear();
		renderList();
	});

	labelModeBtn.addEventListener('click', () => {
		labelMode = MEASURE_LABEL_MODES[(MEASURE_LABEL_MODES.indexOf(labelMode) + 1) % MEASURE_LABEL_MODES.length];
		labelModeBtn.textContent = t(measureLabelModeKey(labelMode));
		writeStored(LABEL_MODE_STORAGE_KEY, labelMode);
		renderList();
	});

	shareBtn.addEventListener('click', () => {
		if (shareUrl) void copyText(shareUrl, showToast);
	});

	labelModeBtn.textContent = t(measureLabelModeKey(labelMode));

	const savedPoints = loadSavedPoints();
	if (savedPoints.length) path.setPoints(savedPoints);
	path.hide();

	renderList();

	const loadFromUrlPoints = coordPairs => {
		const nodes = getNodes();
		path.setPoints(coordPairs.map(point => pointFromLink(point, nodes)));
		setActive(true);
		renderList();
		path.fitBounds();
	};

	return {
		toggle,
		close: () => setActive(false),
		loadFromUrlPoints,
	};
};
