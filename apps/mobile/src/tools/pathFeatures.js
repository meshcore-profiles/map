import { formatDistance, pathSegments } from '@meshcore-map/core/geo';

export const pointFeature = (p, color, label) => ({
	type: 'Feature',
	geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
	properties: { kind: 'point', color, label },
});

const LABEL_ONLY = 'label';

export const buildPathFeatures = (points, { color, labelFor, segmentLabels = true }) => {
	const features = points.map((p, i) => pointFeature(p, color, labelFor(p, i)));
	if (points.length < 2) return features;

	features.push({
		type: 'Feature',
		geometry: { type: 'LineString', coordinates: points.map(p => [p.lng, p.lat]) },
		properties: { kind: 'line', color },
	});

	if (segmentLabels) {
		for (const { from, to, distance } of pathSegments(points)) {
			features.push({
				type: 'Feature',
				geometry: { type: 'Point', coordinates: [(from.lng + to.lng) / 2, (from.lat + to.lat) / 2] },
				properties: { kind: LABEL_ONLY, color, label: formatDistance(distance) },
			});
		}
	}

	return features;
};

// Half the side of the box around a single point (degrees), which has no extent of its own to fit the camera to.
const POINT_MARGIN = 0.02;

// [west, south, east, north]; a plain loop, because spreading thousands of points into Math.min/max overflows the call stack.
export const boundsOf = points => {
	let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
	for (const { lng, lat } of points) {
		if (lng < west) west = lng;
		if (lng > east) east = lng;
		if (lat < south) south = lat;
		if (lat > north) north = lat;
	}

	if (west === east && south === north) return [west - POINT_MARGIN, south - POINT_MARGIN, east + POINT_MARGIN, north + POINT_MARGIN];

	return [west, south, east, north];
};

export const areaFeatures = ([west, south, east, north], color) => {
	const ring = [[west, south], [east, south], [east, north], [west, north], [west, south]];

	return [
		{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { kind: 'fill', color, opacity: 0.15 } },
		{ type: 'Feature', geometry: { type: 'LineString', coordinates: ring }, properties: { kind: 'line', color } },
	];
};
