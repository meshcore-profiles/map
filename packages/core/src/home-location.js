import { haversineDistance } from './geo.js';
import { planOfflineArea } from './offline-areas.js';
import { SITES } from './sites.js';

// A saved location is { lat, lon, source, accuracy? }. 'gps' follows the device. 'manual' is a fixed point picked on the map.
const SOURCES = ['gps', 'manual'];
// Update the saved device position only after significant movement, or a much better fix, to avoid frequent writes.
const SAVE_DISTANCE_M = 500;
// Approximate distance from the center to each edge of a download area.
export const AREA_RADII_KM = [10, 25, 60];
const KM_PER_DEGREE = 111.32;
const MAX_LATITUDE = 85;

const isCoordinate = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;

export const sanitizeLocation = saved => {
	if (!isCoordinate(saved?.lat, 90) || !isCoordinate(saved?.lon, 180) || !SOURCES.includes(saved.source)) return null;

	const location = { lat: saved.lat, lon: saved.lon, source: saved.source };
	if (Number.isFinite(saved.accuracy) && saved.accuracy > 0) location.accuracy = saved.accuracy;

	return location;
};

// A move within the uncertainty of a rough fix is no sign that the device has moved at all.
export const isWorthSaving = (saved, fix) => {
	if ((fix.accuracy ?? Infinity) < (saved.accuracy ?? Infinity) / 2) return true;

	const moved = haversineDistance({ lat: saved.lat, lng: saved.lon }, { lat: fix.lat, lng: fix.lon });

	return moved >= SAVE_DISTANCE_M && moved > (fix.accuracy ?? 0);
};

// The location saved while following the device. followed tells it from one the user has just set; it is not kept between launches.
export const followedLocation = fix => ({ ...fix, source: 'gps', followed: true });

// Offer the Polish node set based on the device region or the selected location.
// The bounding box also includes parts of neighboring countries.
export const mayBeFromPoland = (localeRegion, location) => {
	if (localeRegion === 'pl') return true;
	if (!location) return false;

	const [west, south, east, north] = SITES.pl.bounds;

	return location.lon >= west && location.lon <= east && location.lat >= south && location.lat <= north;
};

// Clamp the center latitude near the poles and keep the bounds within the antimeridian.
const boundsAround = ({ lat, lon }, radiusKm) => {
	const center = Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, lat));
	const dLat = radiusKm / KM_PER_DEGREE;
	const dLon = radiusKm / (KM_PER_DEGREE * Math.cos(center * Math.PI / 180));

	return [Math.max(-180, lon - dLon), center - dLat, Math.min(180, lon + dLon), center + dLat];
};

export const planAreasAround = location => AREA_RADII_KM.flatMap(radiusKm => {
	const bounds = boundsAround(location, radiusKm);
	const plan = planOfflineArea(bounds);

	return plan ? [{ radiusKm, bounds, ...plan }] : [];
});
