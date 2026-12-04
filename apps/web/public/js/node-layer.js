/* global L */
import { convexHull, createClusterIndex } from './cluster-index.js';
import { createNodeMarker } from './node-markers.js';

// Drawn beyond the edges of the view, so a short pan does not show an empty strip.
const VIEW_PADDING = 0.25;
const CLUSTER_SIZE = 40;
const CLUSTER_ZOOM_PADDING = [40, 40];
// As long as the transition of .node-moving in css/map/leaflet.css.
const MOVE_MS = 250;
// A jump over more zoom levels is shown at once.
const MAX_ANIMATED_STEPS = 4;

const clusterSize = count => count < 10 ? 'small' : count < 100 ? 'medium' : 'large';

// The nodes on the map, clustered. Markers exist only for what is in view, so the number of nodes does not decide how many objects the map holds.
export const createNodeLayer = ({ map, clusterLabel }) => {
	const group = L.layerGroup().addTo(map);
	// What is drawn now: a node or a cluster id to its marker.
	const drawn = new Map();
	let index = createClusterIndex([], 1);
	let clusteringZoom = 1;
	let outline = null;
	let nodeClick = null;
	// The node whose popup is open: its marker stays while it can be seen by itself, also outside the view.
	let held = null;
	// The zoom of what is drawn, null before the first drawing of a set.
	let drawnZoom = null;
	// Markers on their way, and those among them which are removed on arrival.
	const moving = new Set();
	const leaving = new Set();
	let moveTimer = null;

	const finishMoves = () => {
		clearTimeout(moveTimer);
		for (const marker of moving) marker.getElement()?.classList.remove('node-moving');
		for (const marker of leaving) group.removeLayer(marker);
		moving.clear();
		leaving.clear();
	};

	// Moves a drawn marker with a transition; place() gives it its end position and opacity.
	const slide = (marker, place) => {
		const element = marker.getElement();
		if (!element) return false;

		// Reading the width applies the start position, so the transition has something to start from.
		void element.offsetWidth;
		element.classList.add('node-moving');
		place();
		moving.add(marker);

		return true;
	};

	// A new marker comes out of the cluster it was part of.
	const emerge = (marker, from) => {
		const target = marker.getLatLng();
		marker.setLatLng(from);
		marker.setOpacity(0);
		const moved = slide(marker, () => {
			marker.setLatLng(target);
			marker.setOpacity(1);
		});
		if (!moved) {
			marker.setLatLng(target);
			marker.setOpacity(1);
		}
	};

	// A marker on its way out goes into the cluster that takes it in.
	const merge = (marker, into) => {
		const moved = slide(marker, () => {
			marker.setLatLng(into);
			marker.setOpacity(0);
		});
		if (moved) leaving.add(marker);
		else group.removeLayer(marker);
	};

	const hideOutline = () => {
		outline?.remove();
		outline = null;
	};

	const remove = key => {
		group.removeLayer(drawn.get(key));
		drawn.delete(key);
		if (held === key) held = null;
	};

	const drawNode = node => {
		const marker = createNodeMarker(node);
		marker.on('click', () => nodeClick?.(node));
		marker.on('popupclose', () => {
			if (held === node) held = null;
		});
		group.addLayer(marker);
		drawn.set(node, marker);

		return marker;
	};

	const zoomInto = id => {
		const bounds = L.latLngBounds(index.nodesOf(id).map(node => [node.lat, node.lon]));
		// At least one level closer, and no further than where the nodes stand by themselves.
		const fitting = map.getBoundsZoom(bounds, false, L.point(CLUSTER_ZOOM_PADDING));
		map.setView(bounds.getCenter(), Math.min(Math.max(fitting, Math.floor(map.getZoom()) + 1), clusteringZoom));
	};

	const drawCluster = ({ id, count, lat, lon }) => {
		const label = clusterLabel(count);
		const marker = L.marker([lat, lon], {
			icon: L.divIcon({ html: `<div><span>${count}</span></div>`, className: `marker-cluster marker-cluster-${clusterSize(count)}`, iconSize: [CLUSTER_SIZE, CLUSTER_SIZE] }),
			alt: label,
		});
		marker.on('add', () => marker.getElement()?.setAttribute('aria-label', label));
		marker.on('click', () => {
			hideOutline();
			zoomInto(id);
		});
		marker.on('mouseover', () => {
			hideOutline();
			outline = L.polygon(convexHull(index.nodesOf(id).map(node => [node.lat, node.lon])), { interactive: false }).addTo(map);
		});
		marker.on('mouseout', hideOutline);
		group.addLayer(marker);
		drawn.set(id, marker);
	};

	const render = () => {
		const bounds = map.getBounds().pad(VIEW_PADDING);
		const zoom = Math.floor(map.getZoom());
		const visible = new Map(index.query({ west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() }, zoom)
			.map(item => [item.node ?? item.cluster.id, item]));

		hideOutline();
		finishMoves();
		const steps = drawnZoom === null ? 0 : zoom - drawnZoom;
		const animated = steps !== 0 && Math.abs(steps) <= MAX_ANIMATED_STEPS;
		drawnZoom = zoom;

		const gone = new Set([...drawn.keys()].filter(key => !visible.has(key) && !(key === held && zoom >= clusteringZoom)));
		const added = new Set();
		for (const [key, item] of visible) {
			if (drawn.has(key)) continue;

			if (item.node) drawNode(item.node);
			else drawCluster(item.cluster);
			added.add(key);
		}

		if (animated && steps > 0) {
			for (const key of gone) {
				if (typeof key !== 'number') continue;

				const from = drawn.get(key).getLatLng();
				for (const part of index.partsOf(key, added, steps)) emerge(drawn.get(part), from);
			}
		} else if (animated) {
			for (const key of added) {
				if (typeof key !== 'number') continue;

				const into = drawn.get(key).getLatLng();
				for (const part of index.partsOf(key, gone, -steps)) {
					merge(drawn.get(part), into);
					drawn.delete(part);
					gone.delete(part);
				}
			}
		}

		for (const key of gone) remove(key);
		if (moving.size) moveTimer = setTimeout(finishMoves, MOVE_MS);
	};

	map.on('moveend', render);

	return {
		onNodeClick(handler) {
			nodeClick = handler;
		},
		// Replaces what the map shows; open popups close with their markers.
		setNodes(nodes, zoom) {
			finishMoves();
			for (const key of [...drawn.keys()]) remove(key);
			drawnZoom = null;
			clusteringZoom = zoom;
			index = createClusterIndex(nodes, zoom);
			render();
		},
		// The marker of one node, drawn if it is not, to open a popup at. It is kept while that popup stays open.
		reveal(node) {
			const marker = drawn.get(node) ?? drawNode(node);
			held = node;
			return marker;
		},
	};
};
