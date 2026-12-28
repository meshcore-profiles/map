import { MAX_TILT } from '/core/links.js';
import { MAX_VIEW_ZOOM, toMaplibreZoom, toMaplibreZoomLimits } from '/core/sites.js';
import { getZoom } from './map-view.js';
import { cameraMotion } from './motion.js';
import { MAP_PERSPECTIVE_KEY, MAP_RELIEF_KEY } from './preferences.js';
import { readStored, readStoredJson, removeStored, writeStored } from './storage.js';

const DEM = 'meshcore-terrain';
// MapLibre draws the relief and its shading worse from one shared source; the browser downloads the tiles once anyway.
const SHADING = 'meshcore-shading';
const HEIGHTS = {
	type: 'raster-dem',
	tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
	encoding: 'terrarium',
	tileSize: 512,
	// Level 12 covers the world, 13 and up only some countries (Poland among them). For a missing tile (404) MapLibre takes the level above, one request
	// at a time, so a higher limit slows down the rest of the world.
	maxzoom: 14,
};
const SHADING_LAYER = { id: SHADING, type: 'hillshade', source: SHADING, paint: { 'hillshade-exaggeration': 0.35 } };
const TERRAIN_CREDIT = '<a href="https://mapterhorn.com/attribution/">Mapterhorn</a>';
const TERRAIN_PITCH = 60;
// How much closer than its last tiles a map can be seen in the 3D terrain, where the tilt makes things look further away. The tiles are enlarged there.
const TERRAIN_EXTRA_ZOOM = 2;
const SKY = { 'atmosphere-blend': 0.9, 'sky-color': '#6296c9', 'horizon-color': '#e5f1ff', 'sky-horizon-blend': 0.65 };

const DEFAULT_RELIEF = { flat: false, globe: false, terrain: true };

const readRelief = () => {
	const saved = readStoredJson(MAP_RELIEF_KEY);

	return Object.fromEntries(Object.entries(DEFAULT_RELIEF).map(([view, shown]) => [view, typeof saved?.[view] === 'boolean' ? saved[view] : shown]));
};

const readView = () => {
	const saved = readStored(MAP_PERSPECTIVE_KEY);

	return saved && Object.hasOwn(DEFAULT_RELIEF, saved) ? saved : 'flat';
};

const saveView = view => {
	if (view === 'flat') removeStored(MAP_PERSPECTIVE_KEY);
	else writeStored(MAP_PERSPECTIVE_KEY, view);
};

// startCamera: the view a link asks for (parseCamera in /core/links.js), which is not saved; null for the one used last.
export const initMapPerspective = ({ map, menu, closeMenu, showCredits, notify, startZoom, startCamera = null }) => {
	const buttons = [...menu.querySelectorAll('[data-view]')];
	const reliefSwitch = menu.querySelector('.map-relief input');
	let mode = startCamera?.view ?? readView();
	let viewHandler = null;
	let relief = readRelief();
	let base = null;
	let hasHeights = false;
	let heightsFailed = false;

	// Seen from straight above, the relief is only its shading, which most maps do not need.
	const canShowRelief = () => mode !== 'flat' || Boolean(base?.needsShading);

	// Never the one of the style: that of VersaTiles would turn the 2D map into a globe.
	const projection = () => ({ type: mode === 'globe' ? 'globe' : 'mercator' });

	const maxZoomOf = basemap => Math.min(basemap.maxZoom + (mode === 'terrain' ? TERRAIN_EXTRA_ZOOM : 0), MAX_VIEW_ZOOM);

	const defaultPitch = () => mode === 'terrain' ? TERRAIN_PITCH : 0;

	const updateControls = () => {
		for (const button of buttons) {
			button.disabled = !base;
			button.setAttribute('aria-pressed', String(button.dataset.view === mode));
		}
		reliefSwitch.disabled = !base || !canShowRelief();
		reliefSwitch.checked = relief[mode] && canShowRelief();
	};

	const allowTilt = allowed => {
		if (allowed) {
			map.setMaxPitch(MAX_TILT);
			// The default circular movement turns the map the other way above its center than below it.
			map.dragRotate.enable({ around: 'center', movement: 'linear' });
			map.touchPitch.enable();
			map.touchZoomRotate.enableRotation();
			map.keyboard.enableRotation();
		} else {
			map.dragRotate.disable();
			map.touchPitch.disable();
			map.touchZoomRotate.disableRotation();
			map.keyboard.disableRotation();
		}
	};

	// Lowering the limit flattens the map at once, so it waits until the map has been laid flat or the movement was cut short.
	const forbidTiltAfterMove = () => map.once('moveend', () => {
		if (mode === 'flat') map.setMaxPitch(0);
	});

	const showHeights = shown => {
		if (shown === Boolean(map.getSource(DEM))) return;

		if (shown) {
			map.addSource(DEM, HEIGHTS);
			map.setTerrain({ source: DEM });
		} else {
			map.setTerrain(null);
			map.removeSource(DEM);
		}
	};

	const showShading = shown => {
		if (shown === Boolean(map.getSource(SHADING))) return;

		if (shown) {
			// Under the labels of the basemap, or right above its last layer: the layers after it are our own shapes.
			const { layers } = base.style;
			const before = layers.find(layer => layer.type === 'symbol')?.id ?? map.getLayersOrder()[layers.length];
			map.addSource(SHADING, HEIGHTS);
			map.addLayer(SHADING_LAYER, before);
		} else {
			map.removeLayer(SHADING);
			map.removeSource(SHADING);
		}
	};

	const apply = () => {
		const shown = relief[mode] && canShowRelief() && !heightsFailed;
		map.setProjection(projection());
		map.setSky(mode === 'flat' ? base.style.sky : SKY);
		if (!map.getSource(DEM) && !map.getSource(SHADING)) hasHeights = false;
		showHeights(shown && mode !== 'flat');
		showShading(shown && base.needsShading);

		const credit = shown && !base.attribution.includes('mapterhorn.com') ? ' | ' + TERRAIN_CREDIT : '';
		showCredits(base.name, base.attribution + credit);
		updateControls();
	};

	// Changes only how the map is drawn: the visitor stays at the same place and zoom.
	const select = next => {
		if (!base) return;
		closeMenu();
		mode = next;
		map.stop();
		heightsFailed = false;
		apply();
		map.setMinZoom(mode === 'globe' ? toMaplibreZoom(0) : toMaplibreZoomLimits().minZoom);
		map.setMaxZoom(toMaplibreZoomLimits(maxZoomOf(base)).maxZoom);
		allowTilt(mode !== 'flat');
		viewHandler?.(mode);
		if (mode === 'flat') forbidTiltAfterMove();
		map.easeTo({ pitch: defaultPitch(), bearing: 0, duration: 650, ...cameraMotion() });
		saveView(mode);
		if (mode !== 'flat') notify('hint');
	};

	for (const button of buttons) button.addEventListener('click', () => select(button.dataset.view));

	reliefSwitch.addEventListener('change', () => {
		if (!base) return;

		relief = { ...relief, [mode]: reliefSwitch.checked };
		writeStored(MAP_RELIEF_KEY, JSON.stringify(relief));
		heightsFailed = false;
		apply();
	});

	const isRelief = sourceId => sourceId === DEM || sourceId === SHADING;

	map.on('sourcedata', ({ sourceId, tile }) => {
		if (isRelief(sourceId) && tile?.state === 'loaded') hasHeights = true;
	});

	// Once some heights are here, a tile that fails later leaves only its own area flat.
	map.on('error', ({ sourceId }) => {
		if (!base || !isRelief(sourceId) || hasHeights || heightsFailed) return;

		heightsFailed = true;
		apply();
		notify('failed');
	});

	updateControls();
	if (mode !== 'flat') {
		allowTilt(true);
		map.jumpTo({ pitch: startCamera?.tilt ?? defaultPitch(), bearing: startCamera?.heading ?? 0 });
	}

	// A flat map cannot be zoomed out as far as a globe, so the zoom of a restored globe has to wait for its projection.
	const openedZoom = getZoom(map);
	let restoringGlobe = mode === 'globe';
	map.on('style.load', () => {
		if (!restoringGlobe || map.getProjection()?.type !== 'globe') return;

		restoringGlobe = false;
		map.setMinZoom(toMaplibreZoom(0));
		// The map may have moved to a node from the link in the meantime.
		if (startZoom !== undefined && getZoom(map) === openedZoom) map.jumpTo({ zoom: toMaplibreZoom(startZoom) });
	});

	return {
		// Calls the handler with the view of now ('flat', 'globe' or 'terrain') and with every next one.
		onView(handler) {
			viewHandler = handler;
			handler(mode);
		},
		// For the address of the map (buildCameraParams in /core/links.js).
		getCamera: () => ({ view: mode, tilt: map.getPitch(), heading: map.getBearing() }),
		prepare(name, basemap) {
			base = null;
			updateControls();
			showCredits(name, basemap.attribution);

			return { ...basemap, maxZoom: maxZoomOf(basemap), style: { ...basemap.style, projection: projection(), ...(mode === 'globe' && { sky: SKY }) } };
		},
		ready(name, basemap) {
			base = { name, ...basemap };
			heightsFailed = false;
			apply();
		},
	};
};
