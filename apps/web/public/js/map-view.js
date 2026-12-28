import { LngLatBounds } from 'maplibre-gl';
import { fromMaplibreZoom, toMaplibreZoom } from '/core/sites.js';
import { cameraMotion } from './motion.js';

// Zoom levels here are those of links and saved views (packages/core/src/sites.js), not MapLibre's.

// With the default 1.2 a flight across Poland takes over 5 seconds.
const FLY_SPEED = 3;

// Rounded, because an animation may end a hair below the level it was going to.
export const getZoom = map => Number(fromMaplibreZoom(map.getZoom()).toFixed(2));

const sizes = new WeakMap();

// { width, height } in pixels. Kept until the map is resized, because reading it from the page while markers change forces a layout of them all.
export const getSize = map => {
	if (!sizes.has(map)) map.on('resize', () => sizes.set(map, null));
	if (!sizes.get(map)) {
		const { clientWidth, clientHeight } = map.getContainer();
		sizes.set(map, { width: clientWidth, height: clientHeight });
	}

	return sizes.get(map);
};

// The world repeats sideways, so the longitude of the map itself may go beyond 180.
export const getCenter = map => map.getCenter().wrap();

export const moveTo = (map, { lat, lng, zoom }, { animate = true } = {}) => {
	const camera = { center: [lng, lat], zoom: toMaplibreZoom(zoom) };
	const motion = cameraMotion(animate);
	if (motion.animate) map.flyTo({ ...camera, ...motion, speed: FLY_SPEED });
	else map.jumpTo(camera);
};

export const boundsOf = points => points.reduce((bounds, { lat, lng }) => bounds.extend([lng, lat]), new LngLatBounds());

// points: [{ lat, lng }]. Only the linear movement of fitBounds can be turned off.
export const fitPoints = (map, points, { padding = 60, maxZoom, animate = true } = {}) => map.fitBounds(boundsOf(points), {
	padding,
	linear: true,
	...cameraMotion(animate),
	...(maxZoom !== undefined && { maxZoom: toMaplibreZoom(maxZoom) }),
});

// place: one of /core/places.js.
export const showPlace = (map, { lat, lng, bounds, zoom }) => {
	if (!bounds) {
		moveTo(map, { lat, lng, zoom });
		return;
	}

	const [west, south, east, north] = bounds;
	fitPoints(map, [{ lat: south, lng: west }, { lat: north, lng: east }], { maxZoom: 17 });
};

// Goes to the zoom that shows all the points, kept between minZoom and maxZoom even if that cuts some of them off.
export const zoomInto = (map, points, { padding, minZoom, maxZoom }) => {
	const bounds = boundsOf(points);
	// There is no such zoom when the map is smaller than the padding.
	const fitting = fromMaplibreZoom(map.cameraForBounds(bounds, { padding })?.zoom ?? 0);
	map.easeTo({ center: bounds.getCenter(), zoom: toMaplibreZoom(Math.min(Math.max(fitting, minZoom), maxZoom)), ...cameraMotion() });
};

// On the elements of markers that take their own clicks.
export const MARKER_CLASS = 'map-marker';

// MapLibre reports the clicks on markers as clicks on the map too.
export const onBackgroundClick = (map, handler) => map.on('click', event => {
	if (!event.originalEvent.target.closest(`.${MARKER_CLASS}`)) handler(event);
});
