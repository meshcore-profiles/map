import { searchNodes } from '/core/nodes.js';
import { suggestionQuery } from '/core/points.js';
import { escapeHtml } from './pathtools.js';
import { nodeResultItems } from './search.js';
import { t } from './i18n.js';

const GAP = 6;

// A list of matching nodes under a tool's field. getText(value) gives the part of the field that names a node; onSelect(node) takes the picked one,
// and exclude(node) leaves out those the field cannot take.
export const initNodeSuggestions = ({ input, anchor = input, getNodes, getText = value => value, exclude = () => false, onSelect }) => {
	const list = document.createElement('ul');
	list.className = 'node-results node-suggestions';
	list.hidden = true;
	// In the body, so the scrolling panel of a modal does not clip it.
	document.body.append(list);
	let results = [];
	let activeIndex = 0;

	const hide = () => {
		list.hidden = true;
	};

	const position = () => {
		const rect = anchor.getBoundingClientRect();
		list.style.top = `${rect.bottom + GAP}px`;
		list.style.left = `${rect.left}px`;
		list.style.width = `${rect.width}px`;
		list.style.maxHeight = `${Math.max(120, Math.min(320, window.innerHeight - rect.bottom - 2 * GAP))}px`;
	};

	const setActiveIndex = index => {
		if (!results.length) return;
		activeIndex = Math.max(0, Math.min(index, results.length - 1));
		[...list.children].forEach((li, i) => li.classList.toggle('active', i === activeIndex));
		list.children[activeIndex].scrollIntoView({ block: 'nearest' });
	};

	const render = () => {
		const query = suggestionQuery(getText(input.value));
		if (!query) {
			hide();
			return;
		}

		results = searchNodes(getNodes(), query).filter(node => !exclude(node));
		list.innerHTML = results.length ? nodeResultItems(results, query) : `<li class="node-results-empty">${escapeHtml(t('common:point.noResults'))}</li>`;
		list.hidden = false;
		position();
		setActiveIndex(0);
	};

	const select = node => {
		hide();
		onSelect(node);
	};

	const nodeAt = e => results[e.target.closest('li[data-index]')?.dataset.index];

	// The field keeps the focus: losing it would commit the half-typed text before the click arrives.
	list.addEventListener('mousedown', e => e.preventDefault());

	list.addEventListener('click', e => {
		const node = nodeAt(e);
		if (node) select(node);
	});

	list.addEventListener('mouseover', e => {
		const node = nodeAt(e);
		if (node) setActiveIndex(results.indexOf(node));
	});

	input.addEventListener('input', render);
	input.addEventListener('blur', hide);

	input.addEventListener('keydown', e => {
		if (list.hidden) return;

		if (e.key === 'Escape') {
			// Only the list closes, not the modal around it.
			e.stopPropagation();
			hide();
		} else if (!results.length) {
			// Nothing to move through or pick.
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			setActiveIndex(activeIndex + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			setActiveIndex(activeIndex - 1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			select(results[activeIndex]);
		}
	});

	const reposition = e => {
		if (!list.hidden && e.target !== list) position();
	};

	window.addEventListener('resize', reposition);
	document.addEventListener('scroll', reposition, true);
};
