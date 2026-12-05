import { t } from './i18n.js';
import { initModal } from './modal.js';
import { initNodeSuggestions } from './node-suggest.js';
import { buildRoute, lastRouteToken, replaceLastRouteToken, routeTokenForNode } from '/core/route.js';
import { PALETTE } from '/core/colors.js';
import { createPathLayer, formatDistance } from './pathtools.js';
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

	// route: the result of buildRoute, or null to empty the list.
	const renderResults = route => {
		if (!route?.tokens.length) {
			listEl.innerHTML = '';
			totalEl.hidden = true;
			return;
		}

		const { tokens, segments, total } = route;
		let segmentIndex = 0;

		listEl.innerHTML = tokens.map(token => {
			if (!token.node) return `<li class="tool-panel-error"><span>${escapeHtml(token.raw)}</span><b>${t('route:notFound')}</b></li>`;

			const segment = segmentIndex < segments.length ? segments[segmentIndex++] : null;
			return `<li><span>${escapeHtml(token.node.adv_name)}</span><b>${segment ? formatDistance(segment.distance) : ''}</b></li>`;
		}).join('');

		totalEl.hidden = false;
		totalEl.textContent = t('route:total', { distance: formatDistance(total) });
	};

	const drawRoute = () => {
		const route = buildRoute(inputEl.value, getNodes());

		path.setPoints(route.points);
		renderResults(route);
	};

	initNodeSuggestions({
		input: inputEl,
		getNodes,
		// Only while typing at the end: a pick replaces the last node of the route.
		getText: value => inputEl.selectionEnd === value.length ? lastRouteToken(value) : '',
		onSelect: node => {
			inputEl.value = replaceLastRouteToken(inputEl.value, routeTokenForNode(node, getNodes()));
			drawRoute();
		},
	});

	drawBtn.addEventListener('click', () => {
		drawRoute();
		path.fitBounds();
	});

	clearBtn.addEventListener('click', () => {
		inputEl.value = '';
		path.clear();
		renderResults(null);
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
