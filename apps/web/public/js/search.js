import { parseCoordinates } from '/core/geo.js';
import { searchNodes } from '/core/nodes.js';
import { createPlaceSearch, isPlaceQuery, PLACE_SEARCH_DELAY_MS, PLACE_SEARCH_ORIGIN } from '/core/places.js';
import { describePoint } from '/core/points.js';
import * as ntools from './node-utils.js';
import { positionDropdown } from './dropdown-position.js';
import { escapeHtml } from '/core/node-utils.js';
import { readStored, writeStored } from './storage.js';
import { showToast } from './toast.js';
import { t } from './i18n.js';

const COORDINATES_ZOOM = 15;
const QUERY_CHANGE_DELAY_MS = 400;

// The match is cut out before escaping, so it can never land inside an HTML entity.
const highlightString = (source, toHighlight) => {
	const start = source.toLowerCase().indexOf(toHighlight.toLowerCase());
	if (start < 0) return escapeHtml(source);

	const end = start + toHighlight.length;
	return `${escapeHtml(source.slice(0, start))}<b>${escapeHtml(source.slice(start, end))}</b>${escapeHtml(source.slice(end))}`;
};

// title and detail are HTML.
const resultItem = ({ index, icon, iconClass, title, detail, detailClass }) => `
	<li data-index="${index}">
		<span class="node-result-icon ${iconClass}" aria-hidden="true">${icon}</span>
		<div class="search-text">
			<h6>${title}</h6>
			${detail ? `<div class="${detailClass}">${detail}</div>` : ''}
		</div>
	</li>
`;

export const nodeResultItems = (nodes, query, firstIndex = 0) => nodes.map((node, i) => resultItem({
	index: firstIndex + i,
	icon: ntools.nodeIconSvg(node),
	iconClass: `update-${node.status}`,
	title: highlightString(node.adv_name, query),
	detail: highlightString(ntools.truncateKey(node.public_key), query),
	detailClass: 'search-pkey',
})).join('');

const placeResultItems = (places, query, firstIndex, icon) => places.map(({ name, area }, i) => resultItem({
	index: firstIndex + i,
	icon: `<svg><use href="/icons/icons.svg#${icon}"></use></svg>`,
	iconClass: 'search-place-icon',
	title: highlightString(name, query),
	detail: escapeHtml(area),
	detailClass: 'search-area',
})).join('');

const placesHeading = searching => {
	const note = searching ? `<span class="toast-spinner"></span>${t('map:search.searchingPlaces')}` : t('map:search.placesSource');

	return `<li class="search-heading" role="presentation">${t('map:search.places')}<span class="search-note">${note}</span></li>`;
};

const messageItem = message => `<li class="node-results-empty" role="presentation">${message}</li>`;

// The connection is ready by the time the visitor stops typing.
const preconnectPlaceSearch = () => {
	const link = document.createElement('link');
	link.rel = 'preconnect';
	link.href = PLACE_SEARCH_ORIGIN;
	link.crossOrigin = 'anonymous';
	document.head.append(link);
};

// getNear: () => { lat, lng, zoom } of the map. onSelectPlace gets a place of /core/places.js, also for typed coordinates.
// linkedQuery: the text a link asks for, searched by runLinkedQuery once the nodes are here. onQueryChange is called after a pause in typing, because
// browsers limit how often the address may change.
export const initSearch = ({ linkedQuery, getNodes, getNear, onSelect, onSelectPlace, onQueryChange }) => {
	const form = document.getElementById('search-form');
	const input = document.getElementById('search-input');
	const list = document.getElementById('search-results');
	const searchPlaces = createPlaceSearch({ language: window.MAP_CONFIG.languageCode });
	let results = [];
	let places = [];
	// null (not a query for places), 'searching', 'done' or 'failed'.
	let placeStatus = null;
	let preconnected = false;
	let activeIndex = 0;
	let placeTimer = 0;
	let queryTimer = 0;
	let placeRequest = null;
	// Its key is shown in the field only while there is nothing typed in; it is no query.
	let openNode = null;
	input.value = linkedQuery;

	const showsNodeKey = () => input.value === openNode?.public_key;
	const getQuery = () => showsNodeKey() ? '' : input.value;

	const setActiveIndex = index => {
		if (!results.length) return;
		activeIndex = Math.max(0, Math.min(index, results.length - 1));
		const items = [...list.querySelectorAll('li[data-index]')];
		items.forEach((li, i) => {
			li.id = `search-result-${i}`;
			li.setAttribute('role', 'option');
			li.setAttribute('aria-selected', String(i === activeIndex));
			li.classList.toggle('active', i === activeIndex);
		});
		items[activeIndex].scrollIntoView({ block: 'nearest' });
		input.setAttribute('aria-activedescendant', items[activeIndex].id);
	};

	const setListOpen = open => {
		list.hidden = !open;
		input.setAttribute('aria-expanded', String(open));
		if (!open) input.setAttribute('aria-activedescendant', '');
	};

	const render = (index = 0) => {
		const query = getQuery();
		const nodes = query ? searchNodes(getNodes(), query) : [];
		const coordinates = parseCoordinates(query);
		const points = coordinates ? [{ name: describePoint(coordinates), area: t('map:search.coordinates'), ...coordinates, bounds: null, zoom: COORDINATES_ZOOM }] : [];

		results = [
			...points.map(place => () => onSelectPlace(place)),
			...nodes.map(node => () => onSelect(node)),
			...places.map(place => () => onSelectPlace(place)),
		];
		const searching = placeStatus === 'searching';
		setListOpen(results.length > 0 || placeStatus !== null);
		if (!list.hidden) positionDropdown(list);
		if (!results.length) input.setAttribute('aria-activedescendant', '');
		list.innerHTML = placeResultItems(points, query, 0, 'locate')
			+ nodeResultItems(nodes, query, points.length)
			+ (searching || places.length ? placesHeading(searching) + placeResultItems(places, query.trim(), points.length + nodes.length, 'map-pin') : '')
			+ (placeStatus === 'failed' ? messageItem(t('map:search.placesFailed')) : '')
			+ (placeStatus === 'done' && !results.length ? messageItem(t('map:search.noResults')) : '');

		setActiveIndex(index);
	};

	const stopPlaceSearch = () => {
		clearTimeout(placeTimer);
		placeRequest?.abort();
		placeRequest = null;
	};

	const findPlaces = async query => {
		placeRequest = new AbortController();
		const { signal } = placeRequest;
		try {
			const found = await searchPlaces(query, { near: getNear(), signal });
			if (signal.aborted) return;

			places = found;
			placeStatus = 'done';
		} catch (err) {
			if (signal.aborted) return;

			console.error('Failed to search for places:', err);
			places = [];
			placeStatus = 'failed';
		}
		// The list may have been closed in the meantime.
		if (!list.hidden) render(activeIndex);
	};

	const onInput = () => {
		openNode = null;
		const query = input.value;
		clearTimeout(queryTimer);
		queryTimer = setTimeout(onQueryChange, QUERY_CHANGE_DELAY_MS);
		stopPlaceSearch();
		if (isPlaceQuery(query)) {
			if (!preconnected) preconnectPlaceSearch();
			preconnected = true;
			// Those that still match stay until the new ones come, so the list does not blink with every letter.
			places = places.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()));
			placeStatus = 'searching';
			placeTimer = setTimeout(() => findPlaces(query), PLACE_SEARCH_DELAY_MS);
		} else {
			places = [];
			placeStatus = null;
		}
		render();
	};

	const getIndex = e => {
		const index = e.target.closest('li[data-index]')?.dataset.index;
		return index === undefined ? -1 : Number(index);
	};

	list.addEventListener('click', e => {
		if (!e.target.closest('.search-heading')) results[getIndex(e)]?.();
		else if (places.length) setActiveIndex(results.length - places.length);
	});

	list.addEventListener('mouseover', e => {
		const index = getIndex(e);
		if (index !== -1) setActiveIndex(index);
	});

	form.addEventListener('submit', e => e.preventDefault());

	input.addEventListener('focus', () => {
		if (readStored('shiftSearchHintShown')) return;
		writeStored('shiftSearchHintShown', '1');
		showToast(t('map:search.shiftHint'), { status: 'info' });
	}, { once: true });

	input.addEventListener('input', onInput);

	// Typing replaces the key of the open node.
	input.addEventListener('focus', () => {
		if (showsNodeKey()) input.select();
	});
	// Otherwise the click that gives the focus would put the caret in and undo the selection.
	input.addEventListener('mousedown', e => {
		if (!showsNodeKey() || document.activeElement === input) return;

		e.preventDefault();
		input.focus();
	});

	input.addEventListener('keydown', e => {
		if (e.key === 'Escape') {
			setListOpen(false);
			input.blur();
			return;
		}

		if (e.key === 'Enter' && showsNodeKey()) {
			e.preventDefault();
			onSelect(openNode);
			return;
		}

		if (list.hidden || !results.length) return;

		if (e.key === 'ArrowDown') {
			e.preventDefault();
			setActiveIndex(activeIndex + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			setActiveIndex(activeIndex - 1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			results[activeIndex]();
		}
	});

	// Shift pressed alone. With another key, the mouse or the wheel it is a shortcut of the browser or the map (Shift+Tab, Shift+arrows, Shift+drag).
	let shiftAlone = false;
	const usedWithShift = () => {
		shiftAlone = false;
	};

	document.addEventListener('keydown', e => {
		const active = document.activeElement;
		const isTyping = active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
		shiftAlone = e.key === 'Shift' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !isTyping;
	});
	document.addEventListener('keyup', e => {
		if (e.key === 'Shift' && shiftAlone) input.focus();
		usedWithShift();
	});
	document.addEventListener('pointerdown', usedWithShift);
	document.addEventListener('wheel', usedWithShift, { passive: true });

	document.addEventListener('click', e => {
		if (!list.hidden && !list.contains(e.target) && !form.contains(e.target)) setListOpen(false);
	});

	window.addEventListener('resize', () => {
		if (!list.hidden) positionDropdown(list);
	});

	return {
		// For a new set of nodes. A list the visitor has closed stays closed.
		refresh() {
			if (!list.hidden || document.activeElement === input) render();
		},
		getQuery,
		// node: null once it is closed.
		setOpenNode(node) {
			if (node) {
				// A click on a marker leaves the focus where it was.
				input.blur();
				// The node came after the text that is still waiting to be reported.
				clearTimeout(queryTimer);
			}
			if (getQuery()) return;

			input.value = node?.public_key ?? '';
			openNode = node;
		},
		// The visitor may have typed something else, or opened a node, in the meantime.
		runLinkedQuery() {
			if (linkedQuery && input.value === linkedQuery) onInput();
		},
		clear() {
			input.value = '';
			input.blur();
			onInput();
		},
	};
};
