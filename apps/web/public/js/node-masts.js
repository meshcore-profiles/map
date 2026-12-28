import { getSize, getZoom, MARKER_CLASS } from './map-view.js';
import { clusterTierOf, ICON_HALF_PX, MAST_FRAMES, MAST_HEIGHTS, MAX_MAST_SCALE, resetStacking, setStacking, squareAround, stackingOf } from './node-markers.js';

// The pitch at which a mast has its full height; seen from straight above it has none.
const FULL_HEIGHT_PITCH = 60;
const MIN_SCALE = 0.35;
// Below this zoom the masts get smaller, down to MIN_ZOOM_SCALE.
const FULL_SIZE_ZOOM = 15;
const ZOOM_STEP = 0.09;
const MIN_ZOOM_SCALE = 0.55;
// Masts further away keep only their icon, until the pointer is over them.
const NAME_MIN_SCALE = 0.55;
// Half the width of a mast, somewhere between its feet and its top.
const MAST_HALF_WIDTH = 7;
const FRAME_TURN = 90 / MAST_FRAMES;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const toRadians = degrees => degrees * Math.PI / 180;

// On a tilted plane the size of things changes linearly with their height on the screen, from 1 in the center to 0 at the horizon.
export const createMastScale = ({ height, pitch, fov, zoom }) => {
	const cameraDistance = height / 2 / Math.tan(toRadians(fov / 2));
	const slope = Math.tan(toRadians(pitch)) / cameraDistance;
	const zoomScale = clamp(1 - (FULL_SIZE_ZOOM - zoom) * ZOOM_STEP, MIN_ZOOM_SCALE, 1);

	return y => clamp(zoomScale * (1 + (y - height / 2) * slope), MIN_SCALE, MAX_MAST_SCALE);
};

// The numbers are those of css/map/masts.css.
const measureMast = ({ y, scale, rise }, type, iconFactor) => {
	const iconScale = Math.max(0.6, scale * 0.9) * iconFactor;
	const top = y - MAST_HEIGHTS[type] * scale * rise;

	return { top, iconScale, iconCenter: top - 14 * iconScale * rise, nameBottom: top - 34 * iconScale };
};

const bodiesOf = ({ x, y, scale, top, iconScale, iconCenter }) => {
	const mastHalf = MAST_HALF_WIDTH * scale;

	return [
		squareAround(x, iconCenter, ICON_HALF_PX * iconScale),
		{ left: x - mastHalf, right: x + mastHalf, top, bottom: y },
	];
};

export const mastFrame = bearing => ((Math.round(bearing / FRAME_TURN) % MAST_FRAMES) + MAST_FRAMES) % MAST_FRAMES;

const isCovered = marker => marker.getElement().classList.contains('maplibregl-marker-covered');

// entries: () => [[node or cluster id, marker]] of everything drawn. layer: the element which holds the markers. canvas: what replaces it while the map moves.
export const createNodeMasts = ({ map, entries, layer, canvas, scales }) => {
	const container = map.getContainer();
	const written = new WeakMap();
	let shown = false;
	let painting = false;
	let focused = null;

	const createLocator = () => {
		const pitch = map.getPitch();
		const rise = Math.sin(toRadians(pitch)) / Math.sin(toRadians(FULL_HEIGHT_PITCH));
		const scaleAt = createMastScale({ height: getSize(map).height, pitch, fov: map.getVerticalFieldOfView(), zoom: getZoom(map) });

		return { rise, locate(marker) {
			const { x, y } = map.project(marker.getLngLat());
			return { x, y, scale: scaleAt(y), rise };
		} };
	};

	const place = () => {
		const { rise, locate } = createLocator();
		container.style.setProperty('--mast-rise', rise.toFixed(3));
		container.style.setProperty('--mast-frame', mastFrame(map.getBearing()));

		return entries().map(([key, marker]) => {
			const position = locate(marker);
			const scale = position.scale.toFixed(2);
			if (written.get(marker) !== scale) {
				written.set(marker, scale);
				marker.getElement().style.setProperty('--mast-scale', scale);
			}
			// The map can be turned, so what is in front follows from the place on the screen.
			setStacking(marker, Math.max(0, Math.round(position.y)));

			return { key, marker, ...position };
		});
	};

	const paint = () => {
		const { locate } = createLocator();
		const items = [];
		for (const [key, marker] of entries()) {
			if (isCovered(marker)) continue;

			const position = locate(marker);
			items.push({ key, marker, order: stackingOf(marker, position.y), ...position, ...(typeof key === 'object' && measureMast(position, key.type, scales.icon)) });
		}
		canvas.draw(items.sort((a, b) => a.order - b.order), mastFrame(map.getBearing()));
	};

	const startPainting = () => {
		painting = true;
		// A hidden element loses the focus, and with it the keyboard would stop moving the map.
		focused = layer.contains(document.activeElement) ? document.activeElement : null;
		if (focused) map.getCanvas().focus({ preventScroll: true });
		canvas.show();
		layer.hidden = true;
	};

	const stopPainting = () => {
		if (!painting) return;

		painting = false;
		layer.hidden = false;
		canvas.hide();
		if (focused && document.activeElement === map.getCanvas()) focused.focus({ preventScroll: true });
		focused = null;
	};

	map.on('move', () => {
		if (!shown) return;

		if (!painting && canvas.isReady()) startPainting();
		if (painting) paint();
		else place();
	});
	map.on('moveend', stopPainting);

	// A press stops a gliding map and brings the markers back under the pointer, so the browser reports a click on the map instead of on the mast.
	const surface = map.getCanvasContainer();
	let pressedWhilePainting = false;
	surface.addEventListener('pointerdown', () => {
		pressedWhilePainting = painting;
	}, true);
	surface.addEventListener('click', event => {
		if (!pressedWhilePainting) return;

		pressedWhilePainting = false;
		const element = document.elementFromPoint(event.clientX, event.clientY)?.closest(`.${MARKER_CLASS}`);
		if (!element || !layer.contains(element) || element.contains(event.target)) return;

		event.stopPropagation();
		element.click();
	}, true);

	return {
		isShown: () => shown,
		isPainting: () => painting,
		setShown(value) {
			shown = value;
			container.classList.toggle('node-masts', shown);
			if (shown) {
				canvas.load();
			} else {
				stopPainting();
				for (const [, marker] of entries()) resetStacking(marker);
			}
		},
		// How far above its place on the map the icon of a node reaches.
		iconTopOf(marker, type) {
			if (!shown) return ICON_HALF_PX * scales.icon;

			const position = createLocator().locate(marker);
			const { iconCenter, iconScale } = measureMast(position, type, scales.icon);
			return position.y - iconCenter + ICON_HALF_PX * iconScale;
		},
		// The ones in front come first, because node-names.js lets the earlier ones cover the later.
		layOut() {
			return place().filter(({ marker }) => !isCovered(marker)).map(item => {
				const { key, marker, x, y, scale } = item;
				if (typeof key !== 'object') return { marker, x, y, named: false, bodies: [squareAround(x, y, clusterTierOf(marker).size * scales.cluster / 2)] };

				const mast = measureMast(item, key.type, scales.icon);
				return { marker, x, y, named: scale >= NAME_MIN_SCALE, bodies: bodiesOf({ ...item, ...mast }), nameBottom: mast.nameBottom };
			}).sort((a, b) => b.y - a.y);
		},
	};
};
