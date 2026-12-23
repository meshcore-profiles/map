import { truncateKey } from '/core/node-utils.js';
import { describePoint, pointFromCoords } from '/core/points.js';
import { resetCopied } from './copy-feedback.js';
import { t } from './i18n.js';

const EDGE_GAP_PX = 8;
// Above the horizon of a tilted map there is no place under the pointer, and MapLibre gives the nearest one.
const SKY_TOLERANCE_PX = 40;

const fillRow = (row, { text, copyValue = text, tooltip }) => {
	const button = row.querySelector('button');
	row.querySelector('span').textContent = text;
	button.dataset.copyValue = copyValue;
	button.title = tooltip;
	resetCopied(button);
};

// getPoint(event): the point of /core/points.js to act on. actions: { name: { run(point), isShown(point) } } for the buttons with that data-action.
export const initMapMenu = ({ map, getPoint, actions }) => {
	const menu = document.getElementById('map-menu');
	const nameRow = document.getElementById('map-menu-name');
	const placeRow = document.getElementById('map-menu-place');
	const buttons = [...menu.querySelectorAll('[data-action]')];
	let point = null;

	const close = () => {
		menu.hidden = true;
	};

	const open = (target, { x, y }) => {
		point = target;
		nameRow.hidden = !point.label;
		fillRow(nameRow, { text: point.label ?? '', tooltip: t('node:actions.copyNameTooltip') });
		if (point.key) {
			fillRow(placeRow, { text: truncateKey(point.key), copyValue: point.key, tooltip: t('node:actions.copyPublicKeyTooltip') });
		} else {
			fillRow(placeRow, { text: describePoint(pointFromCoords(point)), tooltip: t('node:actions.copyCoordsTooltip') });
		}
		for (const button of buttons) button.hidden = actions[button.dataset.action].isShown?.(point) === false;
		menu.hidden = false;
		menu.style.left = `${Math.max(EDGE_GAP_PX, Math.min(x, window.innerWidth - menu.offsetWidth - EDGE_GAP_PX))}px`;
		menu.style.top = `${Math.max(EDGE_GAP_PX, Math.min(y, window.innerHeight - menu.offsetHeight - EDGE_GAP_PX))}px`;
		buttons.find(button => !button.hidden).focus({ preventScroll: true });
	};

	map.on('contextmenu', event => {
		const { x, y } = map.project(event.lngLat);
		if (Math.hypot(x - event.point.x, y - event.point.y) > SKY_TOLERANCE_PX) return;

		const { clientX, clientY } = event.originalEvent;
		open(getPoint(event), { x: clientX, y: clientY });
	});

	for (const button of buttons) {
		button.addEventListener('click', () => {
			close();
			actions[button.dataset.action].run(point);
		});
	}

	menu.addEventListener('keydown', event => {
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!step) return;

		event.preventDefault();
		const shown = buttons.filter(button => !button.hidden);
		shown.at((shown.indexOf(document.activeElement) + step) % shown.length).focus();
	});

	menu.addEventListener('contextmenu', event => event.preventDefault());
	document.addEventListener('keydown', ({ key }) => {
		if (key === 'Escape') close();
	});
	// Not on a click: lifting the finger after a long press makes one.
	document.addEventListener('pointerdown', ({ target }) => {
		if (!menu.contains(target)) close();
	});
	map.on('movestart', close);
	window.addEventListener('resize', close);

	return { open };
};
