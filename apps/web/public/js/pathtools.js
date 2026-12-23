import { t } from './i18n.js';
import { formatDistance, interpolate, pathSegments, totalDistance } from '/core/geo.js';
import { PALETTE } from '/core/colors.js';
import { createDot, createLabel } from './map-marks.js';
import { fitPoints, getZoom, moveTo } from './map-view.js';
import { geojsonSource, lineFeature, OVERLAY_ORDER } from './overlays.js';
import { showToast } from './toast.js';

export const copyText = (text, message = t('common:clipboard.copied')) => navigator.clipboard.writeText(text).then(
	() => showToast(message),
	() => showToast(t('common:clipboard.failed'), { status: 'error' })
);

// query: what one of the builders in /core/links.js gives.
export const copyLink = (query, message) => copyText(`${location.origin}${location.pathname}?${query}`, message);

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

const POINT_DOT_PX = 21;

// id: its own among the overlays of the map.
export const createPathLayer = ({ map, overlays, id, color = PALETTE.blue }) => {
	const layers = [{ type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 3, 'line-dasharray': [2, 2] } }];
	let marks = [];
	let points = [];
	let visible = true;

	const getSegments = () => pathSegments(points);

	const render = () => {
		for (const mark of marks) mark.remove();
		marks = [];
		if (!visible || points.length < 2) overlays.remove(id);
		if (!visible) return;

		marks = points.map((point, i) => createDot(point, { size: POINT_DOT_PX, color, tooltip: point.label || t('common:point.fallback', { n: i + 1 }) }));
		if (points.length > 1) {
			overlays.set(id, { order: OVERLAY_ORDER.path, source: geojsonSource([lineFeature(points)]), layers });
			marks.push(...getSegments().map(({ from, to, distance }) => createLabel(interpolate(from, to, 0.5), 'segment-label', formatDistance(distance))));
		}
		for (const mark of marks) mark.addTo(map);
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
		if (points.length > 1) fitPoints(map, points);
		else if (points.length === 1) moveTo(map, { ...points[0], zoom: Math.max(getZoom(map), 13) });
	};

	const setVisible = value => {
		if (visible === value) return;

		visible = value;
		render();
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
		hide: () => setVisible(false),
		show: () => setVisible(true),
	};
};
