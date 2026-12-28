import { GPUInitializationError, Map as MapLibreMap } from 'maplibre-gl';
import { MAX_VIEW_ZOOM, toMaplibreView, toMaplibreZoomLimits } from '/core/sites.js';
import { followPixelRatio, REFERRER_POLICY } from './basemaps.js';
import { t } from './i18n.js';
import { isMotionReduced } from './motion.js';
import { potatoMode } from './preferences.js';

const showUnsupported = container => {
	const message = document.createElement('p');
	message.className = 'map-unsupported';
	message.setAttribute('role', 'alert');
	message.textContent = t('basemap:webglRequired');
	container.append(message);
};

// view: { lat, lon, zoom }. The map starts empty; basemaps.js gives it its style.
export const createMap = ({ view, ...options }) => {
	const container = document.getElementById('map');
	let map;
	try {
		map = new MapLibreMap({
			container,
			style: { version: 8, sources: {}, layers: [] },
			...toMaplibreView(view),
			// The limit of the shown map follows with its style; a lower one here would cut the zoom of a link to the 3D terrain.
			...toMaplibreZoomLimits(MAX_VIEW_ZOOM),
			attributionControl: false,
			dragRotate: false,
			touchPitch: false,
			maxPitch: 0,
			// Degrees per pixel of a drag with the right button. The defaults (0.8 and -0.5) go from flat to the full tilt in 160 pixels.
			rotateSpeed: 0.3,
			pitchSpeed: -0.2,
			// The default 4096 lowers the pixel ratio on 5K screens, which blurs the map.
			maxCanvasSize: [5120, 5120],
			locale: { 'Popup.Close': t('common:close') },
			reduceMotion: isMotionReduced(),
			transformRequest: url => ({ url, referrerPolicy: REFERRER_POLICY }),
			...(potatoMode && { fadeDuration: 0, pixelRatio: 1, dragPan: { maxSpeed: 0 } }),
			...options,
		});
	} catch (err) {
		if (err instanceof GPUInitializationError) showUnsupported(container);
		throw err;
	}
	map.touchZoomRotate.disableRotation();
	map.keyboard.disableRotation();
	followPixelRatio(map);

	return map;
};
