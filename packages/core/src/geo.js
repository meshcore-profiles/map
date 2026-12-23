import { formatDecimal } from './format.js';

const EARTH_RADIUS = 6371000;
const EFFECTIVE_EARTH_RADIUS = EARTH_RADIUS * 4 / 3;

const toRad = deg => deg * Math.PI / 180;
const toDeg = rad => rad * 180 / Math.PI;

export const haversineDistance = (a, b) => {
	const dLat = toRad(b.lat - a.lat);
	const dLng = toRad(b.lng - a.lng);
	const lat1 = toRad(a.lat);
	const lat2 = toRad(b.lat);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
	return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
};

export const interpolate = (a, b, frac) => ({ lat: a.lat + (b.lat - a.lat) * frac, lng: a.lng + (b.lng - a.lng) * frac });

export const curvatureDrop = (d, total) => (d * (total - d)) / (2 * EFFECTIVE_EARTH_RADIUS);

export const destinationPoint = (origin, bearingDeg, distance) => {
	const delta = distance / EARTH_RADIUS;
	const theta = toRad(bearingDeg);
	const phi1 = toRad(origin.lat);
	const lambda1 = toRad(origin.lng);

	const phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta));
	const lambda2 = lambda1 + Math.atan2(
		Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
		Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2)
	);

	return { lat: toDeg(phi2), lng: ((toDeg(lambda2) + 540) % 360) - 180 };
};

export const parseLatLng = text => {
	const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
	if (!match) return null;

	const lat = Number(match[1]);
	const lng = Number(match[2]);
	if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;

	return { lat, lng };
};

const NUMBER = '\\d+(?:\\.\\d+)?';
const ANGLE = `([-+]?${NUMBER})\\s*°?(?:\\s*(${NUMBER})\\s*')?(?:\\s*(${NUMBER})\\s*")?`;
const SEPARATOR = '(?:[\\s,;]+|(?<=[NSEW°\'"]))';
const HEMISPHERE_FIRST = new RegExp(`^([NSEW])\\s*${ANGLE}${SEPARATOR}([NSEW])\\s*${ANGLE}$`);
const HEMISPHERE_LAST = new RegExp(`^${ANGLE}\\s*([NSEW]?)${SEPARATOR}${ANGLE}\\s*([NSEW]?)$`);
const MAP_LINK = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)|[?&#]m?lat=(-?\d+(?:\.\d+)?)&m?(?:lon|lng)=(-?\d+(?:\.\d+)?)/i;
const DECIMAL_COMMAS = /^(-?\d+),(\d+)[\s;]+(-?\d+),(\d+)$/;

const toDegrees = (hemisphere, degrees, minutes = 0, seconds = 0) => {
	const value = Math.abs(degrees) + minutes / 60 + seconds / 3600;

	return degrees.startsWith('-') || hemisphere === 'S' || hemisphere === 'W' ? -value : value;
};

// The coordinates people paste: whatever parseLatLng takes, "52.1 21.2", "52,1 21,2", "52°6'0\"N 21°12'0\"E", "N 52.1 E 21.2" and links of maps.
// The latitude comes first unless the letters say otherwise.
export const parseCoordinates = text => {
	const link = MAP_LINK.exec(text);
	if (link) return parseLatLng(`${link[1] ?? link[3]},${link[2] ?? link[4]}`);

	// The patterns below take very long to refuse a text with a long run of spaces.
	const clean = text.trim().replace(/\s+/g, ' ').toUpperCase().replace(/''|[″”“]/g, '"').replace(/[′’]/g, '\'').replace(DECIMAL_COMMAS, '$1.$2 $3.$4');
	const first = HEMISPHERE_FIRST.exec(clean);
	const last = first ? null : HEMISPHERE_LAST.exec(clean);
	if (!first && !last) return null;

	const [a, b] = first
		? [first.slice(1, 5), first.slice(5, 9)]
		: [[last[4], ...last.slice(1, 4)], [last[8], ...last.slice(5, 8)]];
	const isLongitude = ([hemisphere]) => hemisphere === 'E' || hemisphere === 'W';
	const isLatitude = ([hemisphere]) => hemisphere === 'N' || hemisphere === 'S';
	if ((isLongitude(a) && isLongitude(b)) || (isLatitude(a) && isLatitude(b))) return null;

	const [lat, lng] = (isLongitude(a) || isLatitude(b) ? [b, a] : [a, b]).map(parts => toDegrees(...parts));

	return Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
};

export const formatDistance = meters => meters >= 1000 ? `${formatDecimal(meters / 1000, 2)} km` : `${Math.round(meters)} m`;

// The stretches between consecutive points: { from, to, distance }.
export const pathSegments = points => points.slice(1).map((to, i) => ({ from: points[i], to, distance: haversineDistance(points[i], to) }));

export const totalDistance = segments => segments.reduce((sum, segment) => sum + segment.distance, 0);
