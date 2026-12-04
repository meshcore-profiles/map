/* global L */
import { t } from './i18n.js';
import { formatDistance, pathSegments, totalDistance } from '/core/geo.js';
import { escapeHtml } from '/core/node-utils.js';
import { PALETTE } from '/core/colors.js';

export { formatDistance } from '/core/geo.js';
export { escapeHtml, resolveNodeByQuery, findNodeNearLatLng } from '/core/node-utils.js';

export const copyText = (text, showToast, message = t('common:copiedToClipboard')) => navigator.clipboard.writeText(text).then(
	() => showToast(message),
	() => showToast(t('common:copyFailed'), { status: 'error' })
);

// Picking a point on the map for a tool in a modal: the modal steps aside until the map or a node is clicked.
// toggle(button, handlers) starts it for the field of that button; the same button again gives up.
export const createModalPicker = ({ map, setPicker, modal }) => {
	let activeButton = null;
	let release = null;

	const stop = () => {
		if (!activeButton) return;

		activeButton.classList.remove('active');
		activeButton = null;
		release?.();
		release = null;
		map.getContainer().classList.remove('pick-cursor');
	};

	const toggle = (button, { onMap, onNode }) => {
		const again = activeButton === button;
		stop();
		if (again) {
			modal.open();
			return;
		}

		activeButton = button;
		button.classList.add('active');
		map.getContainer().classList.add('pick-cursor');
		modal.close();
		modal.toggle.classList.add('active');

		const finish = (handler, value) => {
			handler(value);
			stop();
			modal.open();
		};
		release = setPicker({ onMap: latlng => finish(onMap, latlng), onNode: node => finish(onNode, node) });
	};

	return { toggle, stop, isActive: () => activeButton !== null };
};

const readyPanes = new Set();
export const ensurePane = (map, name, zIndex) => {
	if (readyPanes.has(name)) return;
	map.createPane(name).style.zIndex = zIndex;
	readyPanes.add(name);
};

const ensurePathPane = map => ensurePane(map, 'pathToolsPane', 650);

export const createPathLayer = ({ map, color = PALETTE.blue }) => {
	ensurePathPane(map);
	const group = L.layerGroup().addTo(map);
	let points = [];

	const getSegments = () => pathSegments(points);

	const render = () => {
		group.clearLayers();
		if (!points.length) return;

		points.forEach((pt, i) => {
			L.circleMarker([pt.lat, pt.lng], {
				pane: 'pathToolsPane',
				radius: 9,
				color,
				weight: 3,
				fillColor: color,
				fillOpacity: 0.85,
			}).bindTooltip(pt.label ? escapeHtml(pt.label) : t('common:pointFallback', { n: i + 1 })).addTo(group);
		});

		if (points.length < 2) return;

		L.polyline(points.map(p => [p.lat, p.lng]), { pane: 'pathToolsPane', color, weight: 3, dashArray: '6 6' }).addTo(group);

		for (const { from, to, distance } of getSegments()) {
			const mid = L.latLng((from.lat + to.lat) / 2, (from.lng + to.lng) / 2);

			L.marker(mid, {
				pane: 'pathToolsPane',
				icon: L.divIcon({ className: 'segment-label', html: formatDistance(distance), iconSize: null }),
				interactive: false,
			}).addTo(group);
		}
	};

	const clear = () => {
		points = [];
		render();
	};

	const setPoints = newPoints => {
		points = newPoints;
		render();
	};

	const addPoint = point => {
		points.push(point);
		render();
	};

	const removeLastPoint = () => {
		points.pop();
		render();
	};

	const getTotalDistance = (segments = getSegments()) => totalDistance(segments);

	const fitBounds = () => {
		if (points.length > 1) map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lng])), { padding: [60, 60] });
		else if (points.length === 1) map.setView([points[0].lat, points[0].lng], Math.max(map.getZoom(), 13));
	};

	const hide = () => {
		if (map.hasLayer(group)) map.removeLayer(group);
	};

	const show = () => {
		if (!map.hasLayer(group)) map.addLayer(group);
	};

	return {
		clear,
		setPoints,
		addPoint,
		removeLastPoint,
		getPoints: () => points,
		getSegments,
		getTotalDistance,
		fitBounds,
		hide,
		show,
		remove: () => map.removeLayer(group),
	};
};
