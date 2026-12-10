/* global L */
import { renderSVG as renderQrSvg } from '../vendor/uqr/uqr.mjs';
import { initModal } from './modal.js';
import { getNodePopupHTML } from './node-popup.js';
import { hydrateOwnerCard, loadOwner, peekOwner } from './owner-card.js';

const POPUP_VIEW_PADDING = 10;
const POPUP_MARKER_CLEARANCE = 40;
const POPUP_WIDTH = 430;
const POPUP_WIDTH_WITH_OWNER = 880;
const POPUP_VIEWPORT_GUTTER = 32;
const OWNER_PRELOAD_MS = 600;

const renderQrCode = qrEl => {
	if (!qrEl) return;

	try {
		qrEl.innerHTML = renderQrSvg(qrEl.dataset.qrValue, { ecc: 'M', border: 1, pixelSize: 1, blackColor: '#000', whiteColor: '#fff' });
	} catch (err) {
		console.error('Failed to generate QR code:', err);
	}
};

const setPopupWidth = (popup, width) => {
	popup.options.minWidth = width;
	popup.options.maxWidth = width;
};

const resizePopup = (popup, width) => {
	setPopupWidth(popup, width);
	popup._updateLayout();
	popup._updatePosition();
};

const ownerPopupWidth = () => Math.min(POPUP_WIDTH_WITH_OWNER, window.innerWidth - POPUP_VIEWPORT_GUTTER);

const waitForOwner = node => {
	if (peekOwner(node.public_key) !== undefined) return null;
	return Promise.race([loadOwner(node.public_key), new Promise(resolve => setTimeout(resolve, OWNER_PRELOAD_MS))]);
};

// The details of one node: a popup at its marker, or a panel on narrow screens. onChange(node) runs when the open node changes (null once closed);
// getMarker(node) gives the marker the popup of a node opens at.
export const initNodeView = ({ map, getMarker, onChange }) => {
	const statsBar = document.getElementById('stats-bar');
	const panelContent = document.getElementById('node-panel-content');
	const mobileNodeView = window.matchMedia('(max-width: 700px)');

	document.documentElement.style.setProperty('--node-main-width', `${POPUP_WIDTH}px`);

	// Popups live outside the map pane (which is its own stacking context) so they can sit above the fixed stats bar; the pane mirrors the map pane's offset
	const popupPane = map.createPane('nodePopupPane', map.getContainer());
	popupPane.style.zIndex = 1001;
	const syncPopupPane = () => L.DomUtil.setPosition(popupPane, L.DomUtil.getPosition(map.getPane('mapPane')));
	map.on('move viewreset zoom', syncPopupPane);
	map.on('zoomanim', () => popupPane.classList.add('leaflet-zoom-anim'));
	map.on('zoomend', () => popupPane.classList.remove('leaflet-zoom-anim'));

	let openedNode = null;
	// The popup of the open node, once it is open.
	let openedPopup = null;
	let openToken = 0;
	let centerNextPopup = false;

	const forget = () => {
		openedNode = null;
		openedPopup = null;
		onChange(null);
	};

	// Leaflet's autoPan runs once on open and ignores the fixed stats bar, so the popup is panned into view manually after layout
	const panPopupIntoView = (popup, center = false) => {
		const el = popup.getElement();
		if (!el?.isConnected) return;

		const rect = el.getBoundingClientRect();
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

		if (dx || dy) map.panBy([dx, dy], { animate: !center });
	};

	map.on('popupopen', e => {
		const center = centerNextPopup;
		centerNextPopup = false;
		requestAnimationFrame(() => {
			const qrEl = e.popup.getElement()?.querySelector('.node-qr');
			if (qrEl?.isConnected) renderQrCode(qrEl);
			panPopupIntoView(e.popup, center);
			hydrateOwnerCard(e.popup.getElement(), visible => {
				resizePopup(e.popup, visible ? ownerPopupWidth() : POPUP_WIDTH);
				panPopupIntoView(e.popup, center);
			});
		});
	});

	map.on('popupclose', e => {
		setPopupWidth(e.popup, POPUP_WIDTH);
		// Opening a node closes the popup of the previous one, which must not forget the new one.
		if (openedPopup === e.popup) forget();
	});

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

	// Replaces Leaflet's click-to-open, so popups open only through show().
	const ensurePopup = (marker, node) => {
		if (marker._popupBound) return;

		marker.bindPopup(L.popup({ minWidth: POPUP_WIDTH, maxWidth: POPUP_WIDTH, autoPan: false, pane: 'nodePopupPane', content: () => getNodePopupHTML(node) }));
		marker.off('click', marker._openPopup, marker);
		marker._popupBound = true;
	};

	const show = async (node, { center = false } = {}) => {
		const token = ++openToken;
		openedNode = node;
		openedPopup = null;
		onChange(node);

		await waitForOwner(node);
		if (token !== openToken || openedNode !== node) return;

		if (mobileNodeView.matches) {
			showPanel(node);
			return;
		}

		const marker = getMarker(node);
		ensurePopup(marker, node);
		// Leaflet rebuilds the content of a popup opened again without firing popupopen, which would leave it without its QR code and owner card.
		if (marker.isPopupOpen()) {
			openedPopup = marker.getPopup();
			panPopupIntoView(openedPopup, center);
			return;
		}

		const withOwner = Boolean(peekOwner(node.public_key));
		setPopupWidth(marker.getPopup(), withOwner ? ownerPopupWidth() : POPUP_WIDTH);
		centerNextPopup = center;
		marker.openPopup();
		openedPopup = marker.getPopup();
		centerNextPopup = false;
	};

	return { show };
};
