import { Marker } from 'maplibre-gl';
import { clusterTier, formatClusterCount } from '/core/clusters.js';
import { MARKER_CLASS } from './map-view.js';
import { nodeIconSvg } from './node-utils.js';

// A marker further south covers the one behind it, and the spread nodes cover all the others.
const LATITUDE_Z_STEPS = 1000;
const RAISED_Z = 1_000_000;

const stackingOrder = lat => Math.round((90 - lat) * LATITUDE_Z_STEPS);

const createMarker = ({ lat, lon, label, className, html, onActivate, raised = false }) => {
	const element = document.createElement('div');
	element.className = `${MARKER_CLASS} ${className}`;
	element.innerHTML = html;
	element.tabIndex = 0;
	element.setAttribute('role', 'button');
	element.setAttribute('aria-label', label);
	element.style.zIndex = stackingOrder(lat) + (raised ? RAISED_Z : 0);
	element.addEventListener('click', onActivate);
	element.addEventListener('dblclick', event => event.stopPropagation());
	element.addEventListener('keydown', event => {
		if (event.key !== 'Enter' && event.key !== ' ') return;

		event.preventDefault();
		onActivate();
	});

	return new Marker({ element }).setLngLat([lon, lat]);
};

// position: where to draw a node spread out of its cluster, raised above the others.
export const createNodeMarker = (node, onActivate, position = null) => {
	const marker = createMarker({
		...(position ?? node),
		label: node.adv_name,
		className: node.type === 1 ? 'svg-node-icon' : `svg-node-icon update-${node.status}`,
		html: nodeIconSvg(node, 'width="32" height="32"'),
		onActivate,
		raised: position !== null,
	});
	marker.getElement().title = node.adv_name;

	return marker;
};

export const createClusterMarker = ({ count, lat, lon }, label, onActivate) => createMarker({
	lat,
	lon,
	label,
	className: `marker-cluster marker-cluster-${clusterTier(count).name}`,
	html: `<div><span>${formatClusterCount(count)}</span></div>`,
	onActivate,
});
