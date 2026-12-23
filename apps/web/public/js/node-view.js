import { Popup } from 'maplibre-gl';
import { renderSVG as renderQrSvg } from '../vendor/uqr/uqr.mjs';
import { getSize, onBackgroundClick } from './map-view.js';
import { initModal } from './modal.js';
import { getNodePopupHTML } from './node-popup.js';
import { hydrateOwnerCard, loadOwner, peekOwner } from './owner-card.js';
import { potatoMode } from './preferences.js';

const POPUP_VIEW_PADDING = 10;
const POPUP_MARKER_CLEARANCE = 40;
const POPUP_WIDTH = 430;
const POPUP_WIDTH_WITH_OWNER = 880;
const POPUP_VIEWPORT_GUTTER = 32;
const POPUP_OFFSET = 16;
const OWNER_PRELOAD_MS = 600;
const MAX_PAN_CORRECTIONS = 3;
const PAN_TOLERANCE = 60;

const renderQrCode = qrEl => {
	if (!qrEl) return;

	try {
		qrEl.innerHTML = renderQrSvg(qrEl.dataset.qrValue, { ecc: 'M', border: 1, pixelSize: 1, blackColor: '#000', whiteColor: '#fff' });
	} catch (err) {
		console.error('Failed to generate QR code:', err);
	}
};

const ownerPopupWidth = () => Math.min(POPUP_WIDTH_WITH_OWNER, window.innerWidth - POPUP_VIEWPORT_GUTTER);

const waitForOwner = node => {
	if (peekOwner(node.public_key) !== undefined) return null;
	return Promise.race([loadOwner(node.public_key), new Promise(resolve => setTimeout(resolve, OWNER_PRELOAD_MS))]);
};

export const initNodeView = ({ map, nodeLayer, onChange }) => {
	const statsBar = document.getElementById('stats-bar');
	const panelContent = document.getElementById('node-panel-content');
	const mobileNodeView = window.matchMedia('(max-width: 700px)');

	document.documentElement.style.setProperty('--node-main-width', `${POPUP_WIDTH}px`);

	// The popup always opens upward: panPopupIntoView makes the room, and one that turned around on the way would jump.
	const popup = new Popup({ anchor: 'bottom', offset: POPUP_OFFSET, closeOnClick: false, focusAfterOpen: false, maxWidth: 'none', className: 'node-popup' });
	let popupNode = null;
	let popupMarker = null;
	let popupOffset = POPUP_OFFSET;
	let openedNode = null;
	let openToken = 0;

	const forget = () => {
		openedNode = null;
		onChange(null);
	};

	// The icon may stand at the top of a mast, whose height follows the tilt of the map.
	const liftPopup = () => {
		if (!popupNode) return;

		const element = popupMarker.getElement();
		const { top, height } = element.getBoundingClientRect();
		const iconTop = element.querySelector('svg').getBoundingClientRect().top;
		const offset = Math.max(POPUP_OFFSET, Math.round(top + height / 2 - iconTop));
		if (offset === popupOffset) return;

		popupOffset = offset;
		popup.setOffset(offset);
	};

	map.on('move', liftPopup);

	const setPopupWidth = width => map.getContainer().style.setProperty('--node-popup-width', `${width}px`);

	// MapLibre knows nothing about the fixed stats bar and does not move the map for a popup.
	// On a tilted map a mast grows on its way down the screen and takes the popup up with it, and hills shift the node, so what is still missing at the end
	// is corrected by another pan. previous: the one before, { node, center, x, y: the place it was to bring the node to, correctionsLeft }.
	const panPopupIntoView = (center = false, previous = null) => {
		const rect = popup.getElement().getBoundingClientRect();
		const mapRect = map.getContainer().getBoundingClientRect();
		const minTop = statsBar.getBoundingClientRect().bottom + POPUP_VIEW_PADDING;
		const maxBottom = mapRect.bottom - POPUP_VIEW_PADDING;
		const maxRight = mapRect.right - POPUP_VIEW_PADDING;
		const minLeft = mapRect.left + POPUP_VIEW_PADDING;

		let dx = 0;
		let dy = 0;
		if (rect.right > maxRight) dx = rect.right - maxRight;
		if (rect.left - dx < minLeft) dx = rect.left - minLeft;
		if (center) {
			const free = maxBottom - minTop;
			const span = rect.height + POPUP_MARKER_CLEARANCE;
			dy = rect.top - (minTop + Math.max(0, free - span) / 2);
		} else {
			if (rect.bottom > maxBottom) dy = rect.bottom - maxBottom;
			if (rect.top - dy < minTop) dy = rect.top - minTop;
		}

		if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

		// panBy moves only the center of a tilted map by that many pixels, so the node itself is put in its place.
		const lngLat = popupMarker.getLngLat();
		const from = previous ?? map.project(lngLat);
		const nodePan = { node: popupNode, center, x: from.x - dx, y: from.y - dy, correctionsLeft: previous ? previous.correctionsLeft - 1 : MAX_PAN_CORRECTIONS };
		const { width, height } = getSize(map);
		map.easeTo({ center: lngLat, offset: [nodePan.x - width / 2, nodePan.y - height / 2], animate: !center && !potatoMode }, { nodePan });
	};

	map.on('moveend', ({ nodePan }) => {
		if (!nodePan?.correctionsLeft || nodePan.node !== popupNode) return;

		// Far from its place means that the visitor has taken over the map on the way.
		const { x, y } = map.project(popupMarker.getLngLat());
		if (Math.hypot(x - nodePan.x, y - nodePan.y) <= PAN_TOLERANCE) panPopupIntoView(nodePan.center, nodePan);
	});

	popup.on('close', () => {
		const closedNode = popupNode;
		popupNode = null;
		nodeLayer.release(closedNode);
		// Opening a node closes the popup of the previous one, which must not forget the new one.
		if (openedNode === closedNode) forget();
	});

	onBackgroundClick(map, () => popup.remove());
	map.getContainer().addEventListener('keydown', ({ key }) => {
		if (key === 'Escape') popup.remove();
	});

	const showPopup = (node, center) => {
		const isShown = () => popupNode === node;
		if (isShown()) {
			panPopupIntoView(center);
			return;
		}

		popup.remove();
		popupMarker = nodeLayer.reveal(node, () => popup.remove());
		popupNode = node;
		setPopupWidth(peekOwner(node.public_key) ? ownerPopupWidth() : POPUP_WIDTH);
		popup.setHTML(getNodePopupHTML(node)).setLngLat(popupMarker.getLngLat()).addTo(map);
		liftPopup();

		requestAnimationFrame(() => {
			if (!isShown()) return;

			renderQrCode(popup.getElement().querySelector('.node-qr'));
			panPopupIntoView(center);
			hydrateOwnerCard(popup.getElement(), visible => {
				if (!isShown()) return;

				setPopupWidth(visible ? ownerPopupWidth() : POPUP_WIDTH);
				panPopupIntoView(center);
			});
		});
	};

	const modal = initModal(null, 'node-overlay', { onDismiss: forget });
	document.getElementById('node-modal-close').addEventListener('click', () => {
		modal.close();
		forget();
	});

	const showPanel = node => {
		panelContent.innerHTML = getNodePopupHTML(node);
		modal.open();
		renderQrCode(panelContent.querySelector('.node-qr'));
		hydrateOwnerCard(panelContent);
	};

	const show = async (node, { center = false } = {}) => {
		const token = ++openToken;
		openedNode = node;
		onChange(node);

		await waitForOwner(node);
		if (token !== openToken || openedNode !== node) return;

		if (mobileNodeView.matches) showPanel(node);
		else showPopup(node, center);
	};

	const close = () => {
		popup.remove();
		modal.close();
		// Still waiting for its owner, so there was no popup to close.
		if (openedNode) forget();
	};

	return { show, close };
};
