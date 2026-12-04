import Supercluster from '../vendor/supercluster/supercluster.mjs';

// Clustering of the nodes, without anything of the map that draws them.

const CLUSTER_RADIUS_PX = 80;
// The size of a Leaflet tile, so the radius is counted in screen pixels.
const TILE_SIZE = 256;

// Nodes are clustered below clusteringZoom and shown one by one from it on.
export const createClusterIndex = (nodes, clusteringZoom) => {
	const index = new Supercluster({ radius: CLUSTER_RADIUS_PX, extent: TILE_SIZE, minZoom: 0, maxZoom: clusteringZoom - 1 });
	index.load(nodes.map(node => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [node.lon, node.lat] }, properties: node })));

	// A node stands for itself, a cluster is known by its id.
	const keyOf = ({ properties }) => properties.cluster ? properties.cluster_id : properties;

	return {
		// What is visible in a box at a zoom: { node } or { cluster: { id, count, lat, lon } }.
		query: ({ west, south, east, north }, zoom) => index.getClusters([west, south, east, north], zoom)
			.map(({ properties, geometry: { coordinates: [lon, lat] } }) => properties.cluster
				? { cluster: { id: properties.cluster_id, count: properties.point_count, lat, lon } }
				: { node: properties }),
		nodesOf: id => index.getLeaves(id, Infinity).map(leaf => leaf.properties),
		// Which of the wanted keys the cluster splits into, at most `levels` zoom levels closer.
		partsOf(id, wanted, levels) {
			const found = [];
			const visit = (clusterId, left) => {
				for (const child of index.getChildren(clusterId)) {
					const key = keyOf(child);
					if (wanted.has(key)) found.push(key);
					else if (child.properties.cluster && left > 1) visit(key, left - 1);
				}
			};
			visit(id, levels);

			return found;
		},
	};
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
