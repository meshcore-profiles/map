import { PALETTE } from '/core/colors.js';
import { convexHull, createClusterIndex, spreadOffsets } from './cluster-index.js';
import { getSize, getZoom, onBackgroundClick, zoomInto } from './map-view.js';
import { createMastCanvas } from './mast-canvas.js';
import { createClusterMarker, createNodeMarker } from './node-markers.js';
import { createNodeMasts } from './node-masts.js';
import { createNodeNames } from './node-names.js';
import { geojsonSource, lineFeature, OVERLAY_ORDER, polygonFeature } from './overlays.js';

// Drawn beyond the edges of the view, so a short pan does not show an empty strip.
const VIEW_PADDING = 0.25;
// How far from the center nodes are drawn on a tilted map, in lengths of its longer side. The bounds of such a view reach the horizon, which covers
// tens of times the area seen from above.
const TILTED_REACH = 1.5;
const CLUSTER_ZOOM_PADDING = 40;
const SPREAD_CLUSTER_OPACITY = '0.3';
// As long as the transition of .node-moving in css/map/maplibre.css.
const MOVE_MS = 250;
// A jump over more zoom levels is shown at once.
const MAX_ANIMATED_STEPS = 4;

const OUTLINE_ID = 'cluster-outline';
const OUTLINE_LAYERS = [
	{ type: 'fill', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': PALETTE.blue, 'fill-opacity': 0.2 } },
	{ type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': PALETTE.blue, 'line-width': 3 } },
];
const LEGS_ID = 'spider-legs';
const LEGS_LAYERS = [{ type: 'line', paint: { 'line-color': PALETTE.textMuted, 'line-width': 1.5 } }];

const toPoint = ({ lat, lon }) => ({ lat, lng: lon });

const paddedBounds = map => {
	const bounds = map.getBounds();
	const [west, south, east, north] = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
	const dx = (east - west) * VIEW_PADDING;
	const dy = (north - south) * VIEW_PADDING;

	const padded = { west: west - dx, south: south - dy, east: east + dx, north: north + dy };
	if (!map.getPitch()) return padded;

	const { lat, lng } = map.getCenter();
	const { width, height } = getSize(map);
	const reachLng = TILTED_REACH * Math.max(width, height) * 360 / (256 * 2 ** getZoom(map));
	const reachLat = reachLng * Math.cos(lat * Math.PI / 180);

	return {
		west: Math.max(padded.west, lng - reachLng),
		south: Math.max(padded.south, lat - reachLat),
		east: Math.min(padded.east, lng + reachLng),
		north: Math.min(padded.north, lat + reachLat),
	};
};

// The nodes on the map, clustered. Markers exist only for what is in view, so the number of nodes does not decide how many objects the map holds.
export const createNodeLayer = ({ map, overlays, clusterLabel, animationsEnabled = () => true }) => {
	const drawn = new Map();
	let index = createClusterIndex([], 1);
	let clusteringZoom = 1;
	let nodeClick = null;
	// The node whose popup is open: { node, onHidden }. Its marker stays while it can be seen by itself, also outside the view.
	let held = null;
	// The cluster whose nodes are spread around it: { id, cluster, parts: node to marker }.
	let spread = null;
	// The zoom of what is drawn, null before the first drawing of a set.
	let drawnZoom = null;
	// Markers on their way, and those among them which are removed on arrival.
	const moving = new Set();
	const leaving = new Set();
	let moveTimer = null;

	const entries = () => [...drawn, ...(spread?.parts ?? [])];
	const canvas = createMastCanvas(map);
	// All the markers can be hidden at once in it, which costs the browser far less than hiding each of them.
	const layer = document.createElement('div');
	map.getCanvasContainer().append(layer);
	const scales = { icon: 1, cluster: 1 };
	const masts = createNodeMasts({ map, entries, layer, canvas, scales });
	const names = createNodeNames({ map, entries, masts, scales });

	const finishMoves = () => {
		clearTimeout(moveTimer);
		for (const marker of moving) marker.getElement().classList.remove('node-moving');
		for (const marker of leaving) marker.remove();
		moving.clear();
		leaving.clear();
	};

	// moves: { marker, from, to } for one coming out of its cluster, { marker, to, leaves } for one going into it.
	const animateMoves = moves => {
		if (!moves.length) return;

		for (const { marker, from } of moves) if (from) marker.setLngLat(from).setOpacity('0');
		// Reading the width applies the start positions, so the transitions have something to start from.
		void map.getContainer().offsetWidth;
		for (const { marker, to, leaves } of moves) {
			marker.getElement().classList.add('node-moving');
			marker.setLngLat(to).setOpacity(leaves ? '0' : '1');
			moving.add(marker);
			if (leaves) leaving.add(marker);
		}
		moveTimer = setTimeout(finishMoves, MOVE_MS);
	};

	const hideOutline = () => overlays.remove(OUTLINE_ID);

	const showOutline = id => {
		const hull = convexHull(index.nodesOf(id).map(node => [node.lat, node.lon])).map(([lat, lng]) => ({ lat, lng }));
		const shape = hull.length < 3 ? lineFeature(hull) : polygonFeature(hull);
		overlays.set(OUTLINE_ID, { order: OVERLAY_ORDER.clusterOutline, source: geojsonSource([shape]), layers: OUTLINE_LAYERS });
	};

	const reportHidden = key => {
		if (held?.node !== key) return;

		const { onHidden } = held;
		held = null;
		onHidden?.();
	};

	const remove = key => {
		drawn.get(key).remove();
		drawn.delete(key);
		reportHidden(key);
	};

	const addMarker = marker => {
		marker.addTo(map);
		layer.append(marker.getElement());

		return marker;
	};

	const placeNode = (node, position) => addMarker(createNodeMarker(node, () => nodeClick?.(node), position));

	const drawNode = node => {
		const marker = placeNode(node);
		drawn.set(node, marker);

		return marker;
	};

	const unspread = () => {
		if (!spread) return;

		const { cluster, parts } = spread;
		spread = null;
		overlays.remove(LEGS_ID);
		cluster.setOpacity('1');
		cluster.getElement().setAttribute('aria-expanded', 'false');
		for (const [node, marker] of parts) {
			marker.remove();
			reportHidden(node);
		}
	};

	const positionSpread = ({ id, cluster, parts }) => {
		const nodes = index.nodesOf(id);
		const center = cluster.getLngLat();
		const origin = map.project(center);
		const spacing = Math.max(1, scales.icon);
		const legs = spreadOffsets(nodes.length).map(([x, y], i) => {
			const { lat, lng } = map.unproject([origin.x + x * spacing, origin.y + y * spacing]);
			const marker = parts.get(nodes[i]);
			if (marker) marker.setLngLat([lng, lat]);
			else parts.set(nodes[i], placeNode(nodes[i], { lat, lon: lng }));

			return lineFeature([center, { lat, lng }]);
		});

		overlays.set(LEGS_ID, { order: OVERLAY_ORDER.spiderLegs, source: geojsonSource(legs), layers: LEGS_LAYERS });
	};

	const spreadOut = (id, cluster) => {
		spread = { id, cluster, parts: new Map() };
		positionSpread(spread);
		cluster.setOpacity(SPREAD_CLUSTER_OPACITY);
		cluster.getElement().setAttribute('aria-expanded', 'true');
		names.refresh();
	};

	const activateCluster = id => {
		hideOutline();
		const wasSpread = spread?.id === id;
		unspread();
		if (!index.staysTogether(id)) {
			zoomInto(map, index.nodesOf(id).map(toPoint), { padding: CLUSTER_ZOOM_PADDING, minZoom: Math.floor(getZoom(map)) + 1, maxZoom: clusteringZoom });
		} else if (!wasSpread) {
			spreadOut(id, drawn.get(id));
		}
	};

	const drawCluster = cluster => {
		const { id, count } = cluster;
		const marker = createClusterMarker(cluster, clusterLabel(count), () => activateCluster(id));
		marker.getElement().addEventListener('mouseenter', () => showOutline(id));
		marker.getElement().addEventListener('mouseleave', hideOutline);
		drawn.set(id, addMarker(marker));
	};

	const splitMoves = (gone, added, steps) => [...gone].filter(key => typeof key === 'number').flatMap(key => {
		const from = drawn.get(key).getLngLat();

		return index.partsOf(key, added, steps).map(part => {
			const marker = drawn.get(part);

			return { marker, from, to: marker.getLngLat() };
		});
	});

	const mergeMoves = (gone, added, steps) => [...added].filter(key => typeof key === 'number').flatMap(key => {
		const to = drawn.get(key).getLngLat();

		return index.partsOf(key, gone, steps).map(part => ({ marker: drawn.get(part), part, to, leaves: true }));
	});

	const render = () => {
		const zoom = Math.floor(getZoom(map));
		const visible = new Map(index.query(paddedBounds(map), zoom).map(item => [item.node ?? item.cluster.id, item]));

		hideOutline();
		finishMoves();
		if (spread && (zoom !== drawnZoom || !visible.has(spread.id))) unspread();
		const steps = drawnZoom === null ? 0 : zoom - drawnZoom;
		const animated = steps !== 0 && Math.abs(steps) <= MAX_ANIMATED_STEPS && animationsEnabled();
		drawnZoom = zoom;

		const gone = new Set([...drawn.keys()].filter(key => !visible.has(key) && !(key === held?.node && zoom >= clusteringZoom)));
		const added = new Set();
		for (const [key, item] of visible) {
			if (drawn.has(key)) continue;

			if (item.node) drawNode(item.node);
			else drawCluster(item.cluster);
			added.add(key);
		}

		if (animated && steps > 0) {
			animateMoves(splitMoves(gone, added, steps));
		} else if (animated) {
			const moves = mergeMoves(gone, added, -steps);
			for (const { part } of moves) {
				drawn.delete(part);
				gone.delete(part);
				reportHidden(part);
			}
			animateMoves(moves);
		}

		for (const key of gone) remove(key);
		names.refresh();
	};

	map.on('moveend', render);
	// The transition of a marker on its way would also delay it behind the moving map.
	map.on('movestart', finishMoves);
	map.on('zoomstart', unspread);
	onBackgroundClick(map, unspread);
	map.getContainer().addEventListener('keydown', ({ key }) => {
		if (key === 'Escape') unspread();
	});

	return {
		onNodeClick(handler) {
			nodeClick = handler;
		},
		// Replaces what the map shows; an open popup closes with its marker.
		setNodes(nodes, zoom) {
			finishMoves();
			unspread();
			for (const key of [...drawn.keys()]) remove(key);
			drawnZoom = null;
			clusteringZoom = zoom;
			index = createClusterIndex(nodes, zoom);
			render();
		},
		// The marker of one node, drawn if it is not, to open a popup at. It is kept until release(node); onHidden tells that the map took it away before that.
		reveal(node, onHidden) {
			const spot = index.spotOf(node);
			if (!spread?.parts.has(node) && drawn.has(spot)) {
				unspread();
				spreadOut(spot, drawn.get(spot));
			}

			const shown = spread?.parts.get(node) ?? drawn.get(node);
			const marker = shown ?? drawNode(node);
			if (!shown) names.refresh();
			held = { node, onHidden };
			return marker;
		},
		nodeAt(element) {
			const [key] = entries().find(([, marker]) => marker.getElement().contains(element)) ?? [];

			return typeof key === 'object' ? key : null;
		},
		setMasts(shown) {
			if (shown === masts.isShown()) return;

			masts.setShown(shown);
			names.refresh();
		},
		iconTopOf: (node, marker) => masts.iconTopOf(marker, node.type),
		setMarkerLayout({ icon, cluster, nameHeight }) {
			const resizeSpread = spread && icon !== scales.icon;
			scales.icon = icon;
			scales.cluster = cluster;
			if (resizeSpread) positionSpread(spread);
			names.setHeight(nameHeight);
			names.refresh();
		},
		setNames: names.setEnabled,
		release(node) {
			if (held?.node === node) held = null;
		},
	};
};
