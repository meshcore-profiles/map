// The map view after the mouse wheel is rolled over a point of it: the point under the pointer stays where it is, as in a desktop map.
// A view is { center: [lng, lat], zoom }; MapLibre draws a world of 512 px at zoom 0.

export const WHEEL_ZOOM_PER_NOTCH = 0.5;
export const MIN_ZOOM = 0;
export const MAX_ZOOM = 22;

const WORLD_PX = 512;
const MAX_LAT = 85.0511287798;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const toWorld = ([lng, lat], zoom) => {
	const scale = WORLD_PX * 2 ** zoom;
	const sin = Math.sin(clamp(lat, -MAX_LAT, MAX_LAT) * Math.PI / 180);

	return [(lng + 180) / 360 * scale, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale];
};

const fromWorld = ([x, y], zoom) => {
	const scale = WORLD_PX * 2 ** zoom;

	return [x / scale * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / scale))) * 180 / Math.PI];
};

// pointer: the offset in screen pixels from the middle of the map, bearing: degrees the map is turned by.
// Returns the same view when the wheel has nothing to change (the zoom is already at its limit).
export const zoomAtPointer = ({ center, zoom, bearing = 0 }, notches, pointer, { minZoom = MIN_ZOOM, maxZoom = MAX_ZOOM } = {}) => {
	const next = clamp(zoom + notches * WHEEL_ZOOM_PER_NOTCH, minZoom, maxZoom);
	if (next === zoom) return { center, zoom };

	const radians = bearing * Math.PI / 180;
	const dx = pointer.x * Math.cos(radians) - pointer.y * Math.sin(radians);
	const dy = pointer.x * Math.sin(radians) + pointer.y * Math.cos(radians);

	const [cx, cy] = toWorld(center, zoom);
	const ratio = 2 ** (next - zoom);
	const nextCenter = fromWorld([(cx + dx) * ratio - dx, (cy + dy) * ratio - dy], next);

	return { center: nextCenter, zoom: next };
};
