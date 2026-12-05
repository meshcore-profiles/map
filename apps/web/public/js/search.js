import { searchNodes } from '/core/nodes.js';
import { NODE_TYPE_ICON_NAMES } from '/core/colors.js';
import * as ntools from './node-utils.js';
import { positionDropdown } from './dropdown-position.js';
import { escapeHtml } from './pathtools.js';
import { readStored, writeStored } from './storage.js';
import { showToast } from './toast.js';
import { t } from './i18n.js';

// The match is cut out before escaping, so it can never land inside an HTML entity.
const highlightString = (source, toHighlight) => {
	const start = source.toLowerCase().indexOf(toHighlight.toLowerCase());
	if (start < 0) return escapeHtml(source);

	const end = start + toHighlight.length;
	return `${escapeHtml(source.slice(0, start))}<b>${escapeHtml(source.slice(start, end))}</b>${escapeHtml(source.slice(end))}`;
};

// The rows of a list of found nodes, with the typed text highlighted.
export const nodeResultItems = (nodes, query) => nodes.map((node, index) => `
	<li data-index="${index}">
		<svg width="22" height="22"><use href="/icons/node-types.svg#${NODE_TYPE_ICON_NAMES[node.type]}-plain"></use></svg>
		<div class="search-text">
			<h6>${highlightString(node.adv_name, query)}</h6>
			<div class="search-pkey">${highlightString(ntools.truncateKey(node.public_key), query)}</div>
		</div>
	</li>
`).join('');

// The search field of the header. getNodes() gives the nodes to search, onSelect(node) opens the picked one.
export const initSearch = ({ getNodes, onSelect }) => {
	const form = document.getElementById('search-form');
	const input = document.getElementById('search-input');
	const list = document.getElementById('search-results');
	let results = [];
	let activeIndex = 0;

	const setActiveIndex = index => {
		if (!results.length) return;
		activeIndex = Math.max(0, Math.min(index, results.length - 1));
		[...list.children].forEach((li, i) => li.classList.toggle('active', i === activeIndex));
		list.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
	};

	const render = () => {
		const query = input.value;
		results = query ? searchNodes(getNodes(), query) : [];

		list.hidden = results.length === 0;
		if (!list.hidden) positionDropdown(list);
		list.innerHTML = nodeResultItems(results, query);

		setActiveIndex(0);
	};

	const getIndex = e => {
		const index = e.target.closest('li[data-index]')?.dataset.index;
		return index === undefined ? -1 : Number(index);
	};

	list.addEventListener('click', e => {
		const node = results[getIndex(e)];
		if (node) onSelect(node);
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

	input.addEventListener('input', render);

	input.addEventListener('keydown', e => {
		if (e.key === 'Escape') {
			list.hidden = true;
			input.blur();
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
			onSelect(results[activeIndex]);
		}
	});

	document.addEventListener('keydown', e => {
		if (e.key !== 'Shift') return;

		const active = document.activeElement;
		const isTyping = active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
		if (isTyping) return;

		input.focus();
	});

	document.addEventListener('click', e => {
		if (!list.hidden && !list.contains(e.target) && !form.contains(e.target)) list.hidden = true;
	});

	window.addEventListener('resize', () => {
		if (!list.hidden) positionDropdown(list);
	});

	return {
		render,
		clear() {
			input.value = '';
			render();
		},
	};
};
