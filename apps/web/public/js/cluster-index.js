import Supercluster from '../vendor/supercluster/supercluster.mjs';

// Clustering of the nodes, without anything of the map that draws them.

const CLUSTER_RADIUS_PX = 80;
// The size of a Leaflet tile, so the radius is counted in screen pixels.
const TILE_SIZE = 256;
// Positions equal to this many decimals (about 11 m) count as one spot: zooming in does not pull such nodes apart.
const SPOT_DECIMALS = 4;

// The spots holding more than one node: their ids to their nodes, and each such node to the id.
const findSpots = nodes => {
	const byPosition = new Map();
	for (const node of nodes) {
		const position = `${node.lat.toFixed(SPOT_DECIMALS)},${node.lon.toFixed(SPOT_DECIMALS)}`;
		const group = byPosition.get(position);
		if (group) group.push(node);
		else byPosition.set(position, [node]);
	}

	const spots = new Map();
	const spotOf = new Map();
	for (const [position, group] of byPosition) {
		if (group.length < 2) continue;

		const id = `spot:${position}`;
		spots.set(id, group);
		for (const node of group) spotOf.set(node, id);
	}

	return { spots, spotOf };
};

// Nodes are clustered below clusteringZoom and shown one by one from it on, except those sharing a spot, which stay a cluster with a text id.
export const createClusterIndex = (nodes, clusteringZoom) => {
	const index = new Supercluster({ radius: CLUSTER_RADIUS_PX, extent: TILE_SIZE, minZoom: 0, maxZoom: clusteringZoom - 1 });
	index.load(nodes.map(node => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [node.lon, node.lat] }, properties: node })));

	const { spots, spotOf } = findSpots(nodes);
	// A node stands for itself or for its spot, a cluster is known by its id.
	const keyOf = ({ properties }) => properties.cluster ? properties.cluster_id : spotOf.get(properties) ?? properties;
	const nodesOf = id => spots.get(id) ?? index.getLeaves(id, Infinity).map(leaf => leaf.properties);

	const toItem = ({ properties, geometry: { coordinates: [lon, lat] } }) => properties.cluster
		? { cluster: { id: properties.cluster_id, count: properties.point_count, lat, lon } }
		: { node: properties };

	// Puts one cluster in place of the nodes of each spot.
	const joinSpots = items => {
		const joined = new Map();
		for (const item of items) {
			const id = spotOf.get(item.node);
			if (!id) {
				joined.set(item.node ?? item.cluster.id, item);
				continue;
			}

			const [{ lat, lon }] = spots.get(id);
			joined.set(id, { cluster: { id, count: spots.get(id).length, lat, lon } });
		}

		return [...joined.values()];
	};

	return {
		// What is visible in a box at a zoom: { node } or { cluster: { id, count, lat, lon } }.
		query({ west, south, east, north }, zoom) {
			const items = index.getClusters([west, south, east, north], zoom).map(toItem);
			return zoom < clusteringZoom ? items : joinSpots(items);
		},
		nodesOf,
		// The cluster of the spot a node shares with others, null for a node alone at its position.
		spotOf: node => spotOf.get(node) ?? null,
		// Whether all nodes of the cluster share one spot.
		staysTogether(id) {
			if (spots.has(id)) return true;

			const [first, ...rest] = nodesOf(id);
			const spot = spotOf.get(first);
			return spot !== undefined && rest.every(node => spotOf.get(node) === spot);
		},
		// Which of the wanted keys the cluster splits into, at most `levels` zoom levels closer.
		partsOf(id, wanted, levels) {
			const found = new Set();
			const visit = (clusterId, left) => {
				for (const child of index.getChildren(clusterId)) {
					const key = keyOf(child);
					if (wanted.has(key)) found.add(key);
					else if (child.properties.cluster && left > 1) visit(key, left - 1);
				}
			};
			visit(id, levels);

			return [...found];
		},
	};
};

// Up to this many nodes are spread on a circle, more on a spiral.
const CIRCLE_LIMIT = 8;
const FOOT_SEPARATION_PX = 28;
const MIN_LEG_PX = 35;

// Where to put the nodes of a spread cluster: [x, y] offsets in pixels from its position.
export const spreadOffsets = count => {
	const at = (angle, length) => [length * Math.cos(angle), length * Math.sin(angle)];

	if (count <= CIRCLE_LIMIT) {
		const radius = Math.max(MIN_LEG_PX, FOOT_SEPARATION_PX * (count + 2) / (2 * Math.PI));
		return Array.from({ length: count }, (_, i) => at(Math.PI / 6 + i * 2 * Math.PI / count, radius));
	}

	let angle = 0;
	let length = MIN_LEG_PX;
	return Array.from({ length: count }, () => {
		angle += FOOT_SEPARATION_PX / length;
		const offset = at(angle, length);
		length += 2 * Math.PI * 5 / angle;
		return offset;
	});
};

const cross = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);

const halfHull = points => {
	const hull = [];
	for (const point of points) {
		while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) hull.pop();
		hull.push(point);
	}
	hull.pop();
	return hull;
};

// The outline around [lat, lon] points (monotone chain); fewer than three points are returned as they are.
export const convexHull = points => {
	if (points.length < 3) return points;

	const sorted = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
	return [...halfHull(sorted), ...halfHull(sorted.reverse())];
};
