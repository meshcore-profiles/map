import { t } from './i18n.js';
import { initModal } from './modal.js';
import { splitRouteTokens } from '/core/route.js';
import { PALETTE } from '/core/colors.js';
import { createPathLayer, formatDistance, resolveNodeByQuery } from './pathtools.js';
import { readStored, removeStored, writeStored } from './storage.js';

const STORAGE_KEY = 'routeToolInput';

export const initRouteTool = ({ map, getNodes, escapeHtml }) => {
	const modal = initModal('route-toggle', 'route-overlay');
	const closeBtn = document.getElementById('route-close-btn');
	const inputEl = document.getElementById('route-input');
	const drawBtn = document.getElementById('route-draw-btn');
	const clearBtn = document.getElementById('route-clear-btn');
	const totalEl = document.getElementById('route-total');
	const listEl = document.getElementById('route-result-list');

	const path = createPathLayer({ map, color: PALETTE.green });

	const renderResults = tokens => {
		if (!tokens.length) {
			listEl.innerHTML = '';
			totalEl.hidden = true;
			return;
		}

		const segments = path.getSegments();
		let segmentIndex = 0;

		listEl.innerHTML = tokens.map(token => {
			if (!token.node) return `<li class="tool-panel-error"><span>${escapeHtml(token.raw)}</span><b>${t('route:notFound')}</b></li>`;

			const segment = segmentIndex < segments.length ? segments[segmentIndex++] : null;
			return `<li><span>${escapeHtml(token.node.adv_name)}</span><b>${segment ? formatDistance(segment.distance) : ''}</b></li>`;
		}).join('');

		totalEl.hidden = false;
		totalEl.textContent = t('route:total', { distance: formatDistance(path.getTotalDistance(segments)) });
	};

	const drawRoute = () => {
		const nodes = getNodes();
		const tokens = splitRouteTokens(inputEl.value).map(raw => ({ raw, node: resolveNodeByQuery(raw, nodes) }));

		path.setPoints(tokens.filter(token => token.node).map(token => ({ lat: token.node.lat, lng: token.node.lon, label: token.node.adv_name })));
		renderResults(tokens);
		return tokens;
	};

	drawBtn.addEventListener('click', () => {
		drawRoute();
		path.fitBounds();
	});

	clearBtn.addEventListener('click', () => {
		inputEl.value = '';
		path.clear();
		renderResults([]);
		removeStored(STORAGE_KEY);
	});

	const closeAndSave = () => {
		if (inputEl.value.trim()) writeStored(STORAGE_KEY, inputEl.value);
		else removeStored(STORAGE_KEY);
		modal.close();
	};

	closeBtn.addEventListener('click', closeAndSave);

	const savedInput = readStored(STORAGE_KEY);
	if (savedInput) {
		inputEl.value = savedInput;
		drawRoute();
	}

	return { ...modal, close: closeAndSave };
};
