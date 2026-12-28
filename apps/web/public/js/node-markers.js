import { Marker } from 'maplibre-gl';
import { clusterTier, formatClusterCount } from '/core/clusters.js';
import { escapeHtml } from '/core/node-utils.js';
import { MARKER_CLASS } from './map-view.js';
import { nodeIconSvg } from './node-utils.js';

// A marker further south covers the one behind it, and the spread nodes cover all the others.
const LATITUDE_Z_STEPS = 1000;
const RAISED_Z = 1_000_000;

// In pixels, by node type: companions and sensors stand on a pole, repeaters and room servers on a lattice mast (css/map/masts.css).
export const MAST_HEIGHTS = { 1: 30, 2: 96, 3: 76, 4: 42 };
export const isOnLattice = type => type === 2 || type === 3;
export const MAX_MAST_SCALE = 1.4;
// icons/mast.svg (scripts/mast.js) holds a quarter turn of the lattice mast; the other three look the same.
// So many that a step moves the feet by less than a pixel, or the masts would jerk on a smoothly turning map.
export const MAST_FRAMES = 36;

// As in css/map/maplibre.css.
export const ICON_HALF_PX = 16;

const clusterTiers = new WeakMap();
export const clusterTierOf = marker => clusterTiers.get(marker);

export const squareAround = (x, y, half) => ({ left: x - half, right: x + half, top: y - half, bottom: y + half });

const stackingOrder = lat => Math.round((90 - lat) * LATITUDE_Z_STEPS);

const raisedMarkers = new WeakSet();

export const stackingOf = (marker, order) => order + (raisedMarkers.has(marker) ? RAISED_Z : 0);

export const setStacking = (marker, order) => {
	marker.getElement().style.zIndex = stackingOf(marker, order);
};

export const resetStacking = marker => setStacking(marker, stackingOrder(marker.getLngLat().lat));

export const createMarkerButton = ({ className, html, onActivate }) => {
	const element = document.createElement('div');
	element.className = `${MARKER_CLASS} ${className}`;
	element.innerHTML = html;
	element.tabIndex = 0;
	element.setAttribute('role', 'button');
	element.addEventListener('click', onActivate);
	element.addEventListener('dblclick', event => event.stopPropagation());
	element.addEventListener('keydown', event => {
		if (event.key !== 'Enter' && event.key !== ' ') return;

		event.preventDefault();
		onActivate();
	});

	return element;
};

const createMarker = ({ lat, lon, label, raised = false, ...button }) => {
	const element = createMarkerButton(button);
	element.setAttribute('aria-label', label);

	const marker = new Marker({ element }).setLngLat([lon, lat]);
	if (raised) raisedMarkers.add(marker);
	resetStacking(marker);

	return marker;
};

// position: where to draw a node spread out of its cluster, raised above the others.
export const createNodeMarker = (node, onActivate, position = null) => {
	const marker = createMarker({
		...(position ?? node),
		label: node.adv_name,
		className: ['svg-node-icon', node.type !== 1 && `update-${node.status}`, isOnLattice(node.type) && 'on-lattice'].filter(Boolean).join(' '),
		html: `${nodeIconSvg(node, 'width="32" height="32"')}<span class="map-label node-name" aria-hidden="true">${escapeHtml(node.adv_name)}</span>`,
		onActivate,
		raised: position !== null,
	});
	const element = marker.getElement();
	element.title = node.adv_name;
	element.style.setProperty('--mast-height', `${MAST_HEIGHTS[node.type]}px`);

	return marker;
};

export const createClusterMarker = ({ count, lat, lon }, label, onActivate) => {
	const tier = clusterTier(count);
	const marker = createMarker({
		lat,
		lon,
		label,
		className: `marker-cluster marker-cluster-${tier.name}`,
		html: `<div><span>${formatClusterCount(count)}</span></div>`,
		onActivate,
	});
	clusterTiers.set(marker, tier);
	return marker;
};
