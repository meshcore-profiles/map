import { t } from './i18n.js';
import { copyText, createPathLayer, formatDistance } from './pathtools.js';
import { readStored, readStoredJson, removeStored, writeStored } from './storage.js';
import { buildMeasureQuery } from '/core/links.js';
import { PALETTE } from '/core/colors.js';
import { pointFromCoords, pointFromLink, pointFromNode } from '/core/points.js';
import { buildMeshCorePath, DEFAULT_PATH_HASH_SIZE, MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel, PATH_HASH_SIZES } from '/core/measure.js';
import { potatoMode } from './preferences.js';

const STORAGE_KEY = 'measureToolPoints';
const LABEL_MODE_STORAGE_KEY = 'measureLabelMode';
const HASH_SIZE_STORAGE_KEY = 'measurePathHashSize';
const POINT_HIT_RADIUS_PX = 14;
const POINT_ZOOM = 16;

const loadSavedPoints = () => {
	const raw = readStoredJson(STORAGE_KEY);
	// Points saved by earlier versions call the node's key "nodeKey".
	return Array.isArray(raw) ? raw.map(({ nodeKey, ...point }) => nodeKey ? { ...point, key: nodeKey } : point) : [];
};

// onChange() runs when what getLinkQuery() gives may have changed.
export const initMeasureTool = ({ map, setPicker, escapeHtml, getNodes, showToast, onChange }) => {
	const toggle = document.getElementById('measure-toggle');
	const panel = document.getElementById('measure-panel');
	const closeBtn = document.getElementById('measure-close-btn');
	const listEl = document.getElementById('measure-list');
	const totalEl = document.getElementById('measure-total');
	const undoBtn = document.getElementById('measure-undo-btn');
	const clearBtn = document.getElementById('measure-clear-btn');
	const hintEl = document.getElementById('measure-hint');
	const hintTextEl = document.getElementById('measure-hint-text');
	const countEl = document.getElementById('measure-count');
	const summaryEl = document.getElementById('measure-summary');
	const detailsEl = document.getElementById('measure-details');
	const labelModesEl = document.getElementById('measure-label-modes');
	const hashSizesEl = document.getElementById('measure-hash-sizes');
	const pathEl = document.getElementById('measure-path');
	const pathHelpEl = document.getElementById('measure-path-help');
	const pathNoteEl = document.getElementById('measure-path-note');
	const copyPathBtn = document.getElementById('measure-copy-path-btn');
	const shareBtn = document.getElementById('measure-share-btn');

	const path = createPathLayer({ map, color: PALETTE.blue });
	let active = false;
	let clearPicker = null;
	const savedLabelMode = readStored(LABEL_MODE_STORAGE_KEY);
	const labelMode = savedLabelMode === 'bytes' ? '2' : MEASURE_LABEL_MODES.includes(savedLabelMode) ? savedLabelMode : 'name';
	const savedHashSize = Number(readStored(HASH_SIZE_STORAGE_KEY));
	let hashSize = PATH_HASH_SIZES.includes(savedHashSize) ? savedHashSize : DEFAULT_PATH_HASH_SIZE;
	let meshPath = '';

	const getPointLabel = (point, index) => measurePointLabel({
		mode: labelModesEl.value,
		key: point.key,
		name: point.label,
		fallback: t('common:point.fallback', { n: index + 1 }),
	});

	const renderPath = points => {
		const { text, skipped, maxHops, tooLong } = buildMeshCorePath(points, hashSize);
		meshPath = text;

		// A long path wraps between hops; <wbr> adds nothing to a selected or copied text.
		if (text) pathEl.replaceChildren(...text.split(/(?<=,)/).flatMap(hop => [hop, document.createElement('wbr')]));
		else pathEl.textContent = t('measure:path.empty');
		pathEl.classList.toggle('empty', !text);
		copyPathBtn.hidden = !text;
		pathHelpEl.hidden = !text;

		const note = tooLong ? t('measure:path.tooLong', { max: maxHops }) : text && skipped ? t('measure:path.skipped', { count: skipped }) : '';
		pathNoteEl.textContent = note;
		pathNoteEl.hidden = !note;
		pathNoteEl.classList.toggle('warning', tooLong);
	};

	const renderMeasurement = () => {
		const segments = path.getSegments();
		const points = path.getPoints();

		listEl.innerHTML = points.map((point, i) => {
			const label = escapeHtml(getPointLabel(point, i));
			const remove = escapeHtml(t('measure:removePointTooltip', { n: i + 1 }));

			return `
				<li>
					<button type="button" class="measure-goto" data-goto="${i}">
						<span class="measure-number">${i + 1}</span>
						<span class="measure-name" title="${label}">${label}</span>
						${i ? `<span class="measure-distance">+${formatDistance(segments[i - 1].distance)}</span>` : ''}
					</button>
					<button type="button" class="modal-close-btn measure-remove" data-index="${i}" title="${remove}" aria-label="${remove}"><svg class="icon" aria-hidden="true"><use href="/icons/icons.svg#close"></use></svg></button>
				</li>
			`;
		}).join('');

		hintEl.hidden = points.length > 1;
		hintTextEl.textContent = t(points.length ? 'measure:selectSecondPoint' : 'measure:hint');
		detailsEl.hidden = points.length === 0;
		summaryEl.hidden = segments.length === 0;
		totalEl.textContent = formatDistance(path.getTotalDistance(segments));
		countEl.textContent = t('measure:pointCount', { count: points.length });

		renderPath(points);
	};

	const update = () => {
		renderMeasurement();
		onChange();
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

		update();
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

		onChange();
	};

	toggle.addEventListener('click', () => setActive(!active));
	closeBtn.addEventListener('click', () => setActive(false));

	undoBtn.addEventListener('click', () => {
		path.removeLastPoint();
		update();
	});

	clearBtn.addEventListener('click', () => {
		path.clear();
		update();
	});

	labelModesEl.replaceChildren(...MEASURE_LABEL_MODES.map(mode => new Option(t(measureLabelModeKey(mode)), mode)));
	labelModesEl.value = labelMode;
	labelModesEl.addEventListener('change', () => {
		writeStored(LABEL_MODE_STORAGE_KEY, labelModesEl.value);
		renderMeasurement();
	});

	hashSizesEl.innerHTML = PATH_HASH_SIZES.map(size => `
		<label>
			<input type="radio" name="measure-hash-size" value="${size}"${size === hashSize ? ' checked' : ''}>
			<span>${escapeHtml(t(measureLabelModeKey(String(size))))}</span>
		</label>
	`).join('');
	hashSizesEl.addEventListener('change', e => {
		hashSize = Number(e.target.value);
		writeStored(HASH_SIZE_STORAGE_KEY, String(hashSize));
		renderPath(path.getPoints());
	});

	listEl.addEventListener('click', e => {
		const goto = e.target.closest('[data-goto]')?.dataset.goto;
		if (goto !== undefined) {
			const { lat, lng } = path.getPoints()[Number(goto)];
			map.flyTo([lat, lng], Math.max(map.getZoom(), POINT_ZOOM), { animate: !potatoMode });
			return;
		}

		const index = e.target.closest('[data-index]')?.dataset.index;
		if (index === undefined) return;

		path.setPoints(path.getPoints().filter((_, i) => i !== Number(index)));
		update();
	});

	copyPathBtn.addEventListener('click', () => {
		if (meshPath) void copyText(meshPath, showToast, t('measure:path.copied'));
	});

	shareBtn.addEventListener('click', () => {
		const points = path.getPoints();
		if (points.length) void copyText(`${location.origin}${location.pathname}?${buildMeasureQuery(points)}`, showToast);
	});

	const savedPoints = loadSavedPoints();
	if (savedPoints.length) path.setPoints(savedPoints);
	path.hide();

	renderMeasurement();

	const loadFromUrlPoints = coordPairs => {
		const nodes = getNodes();
		path.setPoints(coordPairs.map(point => pointFromLink(point, nodes)));
		setActive(true);
		renderMeasurement();
		path.fitBounds();
	};

	return {
		toggle,
		close: () => setActive(false),
		loadFromUrlPoints,
		getLinkQuery: () => active && path.getPoints().length ? buildMeasureQuery(path.getPoints()) : '',
	};
};
