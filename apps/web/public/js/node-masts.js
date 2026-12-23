import { getSize, getZoom } from './map-view.js';
import { CLUSTER_HALF_PX, ICON_HALF_PX, MAST_HEIGHTS, resetStacking, setStacking, squareAround } from './node-markers.js';

// The pitch at which a mast has its full height; seen from straight above it has none.
const FULL_HEIGHT_PITCH = 60;
const MIN_SCALE = 0.35;
const MAX_SCALE = 1.4;
// Every change of the scale makes the browser restyle the whole mast. A step moves its top by a pixel or two, and most masts need none in a frame.
const SCALE_STEP = 0.02;
// Below this zoom the masts get smaller, down to MIN_ZOOM_SCALE.
const FULL_SIZE_ZOOM = 15;
const ZOOM_STEP = 0.09;
const MIN_ZOOM_SCALE = 0.55;
// Masts further away keep only their icon, until the pointer is over them.
const NAME_MIN_SCALE = 0.55;
// Half the width of a mast, somewhere between its feet and its top.
const MAST_HALF_WIDTH = 7;
// icons/mast.svg (scripts/mast.js) holds a quarter turn of the lattice mast; the other three look the same.
const FRAMES = 12;
const FRAME_TURN = 90 / FRAMES;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const toRadians = degrees => degrees * Math.PI / 180;

// On a tilted plane the size of things changes linearly with their height on the screen, from 1 in the center to 0 at the horizon.
export const createMastScale = ({ height, pitch, fov, zoom }) => {
	const cameraDistance = height / 2 / Math.tan(toRadians(fov / 2));
	const slope = Math.tan(toRadians(pitch)) / cameraDistance;
	const zoomScale = clamp(1 - (FULL_SIZE_ZOOM - zoom) * ZOOM_STEP, MIN_ZOOM_SCALE, 1);

	return y => clamp(zoomScale * (1 + (y - height / 2) * slope), MIN_SCALE, MAX_SCALE);
};

// The numbers are those of css/map/masts.css.
const measureMast = ({ x, y, scale, rise }, type) => {
	const iconScale = Math.max(0.6, scale * 0.9);
	const top = y - MAST_HEIGHTS[type] * scale * rise;
	const iconCenter = top - 14 * iconScale * rise;
	const mastHalf = MAST_HALF_WIDTH * scale;

	return {
		bodies: [
			squareAround(x, iconCenter, ICON_HALF_PX * iconScale),
			{ left: x - mastHalf, right: x + mastHalf, top, bottom: y },
		],
		nameBottom: top - 34 * iconScale,
	};
};

export const mastFrame = bearing => ((Math.round(bearing / FRAME_TURN) % FRAMES) + FRAMES) % FRAMES;

// entries: () => [[node or cluster id, marker]] of everything drawn.
export const createNodeMasts = ({ map, entries }) => {
	const container = map.getContainer();
	const scales = new WeakMap();
	let shown = false;

	const place = onPlaced => {
		const pitch = map.getPitch();
		const rise = Math.sin(toRadians(pitch)) / Math.sin(toRadians(FULL_HEIGHT_PITCH));
		const scaleAt = createMastScale({ height: getSize(map).height, pitch, fov: map.getVerticalFieldOfView(), zoom: getZoom(map) });
		container.style.setProperty('--mast-rise', rise.toFixed(3));
		container.style.setProperty('--mast-frame', mastFrame(map.getBearing()));

		for (const [key, marker] of entries()) {
			const { x, y } = map.project(marker.getLngLat());
			const scale = Math.round(scaleAt(y) / SCALE_STEP) * SCALE_STEP;
			if (scales.get(marker) !== scale) {
				scales.set(marker, scale);
				marker.getElement().style.setProperty('--mast-scale', scale.toFixed(2));
			}
			// The map can be turned, so what is in front follows from the place on the screen.
			setStacking(marker, Math.max(0, Math.round(y)));
			onPlaced?.(key, marker, { x, y, scale, rise });
		}
	};

	map.on('move', () => {
		if (shown) place();
	});

	return {
		isShown: () => shown,
		setShown(value) {
			shown = value;
			container.classList.toggle('node-masts', shown);
			if (!shown) for (const [, marker] of entries()) resetStacking(marker);
		},
		// The ones in front come first, because node-names.js lets the earlier ones cover the later.
		layOut() {
			const items = [];
			place((key, marker, position) => {
				if (marker.getElement().classList.contains('maplibregl-marker-covered')) return;

				const { x, y, scale } = position;
				if (typeof key === 'object') items.push({ marker, x, y, named: scale >= NAME_MIN_SCALE, ...measureMast(position, key.type) });
				else items.push({ marker, x, y, named: false, bodies: [squareAround(x, y, CLUSTER_HALF_PX)] });
			});

			return items.sort((a, b) => b.y - a.y);
		},
	};
};
