import { Marker } from 'maplibre-gl';

// Marks of the tools. They are elements rather than overlay shapes, so that they cover the nodes: a point of a route lies exactly on one.

const createMark = ({ lat, lng }, className) => {
	const element = document.createElement('div');
	element.className = className;

	return new Marker({ element }).setLngLat([lng, lat]);
};

// tooltip: shown by overlays.js while the dot is hovered.
export const createDot = (point, { size, color, tooltip }) => {
	const dot = createMark(point, 'map-dot');
	const element = dot.getElement();
	element.style.setProperty('--dot-size', `${size}px`);
	element.style.setProperty('--dot-color', color);
	element.dataset.tooltip = tooltip;

	return dot;
};

export const createLabel = (point, className, text) => {
	const label = createMark(point, className);
	label.getElement().textContent = text;

	return label;
};
