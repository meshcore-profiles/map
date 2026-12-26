import { basemapPixelRatio, createBasemapCatalog, ESRI_HYBRID_NAME, FORBIDDEN_STATUS, mergeApiKeys, rasterTileUrls } from '/core/basemaps.js';
import { localizeMapStyle } from '/core/map-language.js';
import { createRequestPauses } from '/core/request-pauses.js';
import { toMaplibreZoomLimits } from '/core/sites.js';
import { ESRI_POWERED_BY, esriSourceCredits, tidyEsriStyle } from '/core/vector-styles.js';
import { loadCustomApiKeys } from './api-keys.js';
import { potatoMode, readMapLanguage } from './preferences.js';
import { t, tRaw } from './i18n.js';
import { escapeHtml } from '/core/node-utils.js';

// The keys are restricted by referrer, and the page's policy can be overridden on the way (a proxy setting same-origin), which would send none.
export const REFERRER_POLICY = 'strict-origin-when-cross-origin';

const LOAD_TIMEOUT_MS = 20000;

const mapLanguage = readMapLanguage() || window.MAP_CONFIG.mapLanguage || 'local';

// Names, URLs, default and fallback order are shared with the mobile app (packages/core/src/basemaps.js). Keys the visitor entered replace the server's.
export const catalog = createBasemapCatalog({
	...mergeApiKeys(window.MAP_CONFIG.basemaps, loadCustomApiKeys()),
	maptilerHybridMapId: window.MAP_CONFIG.maptilerHybridMapId,
	mapLanguage,
});

export const basemapInfo = tRaw('basemap:info');
const attributions = tRaw('basemap:attribution');

// {ratio} becomes "@2x" on a dense screen.
const rasterStyle = basemap => ({
	version: 8,
	sources: { base: { type: 'raster', tiles: rasterTileUrls(basemap, '{ratio}'), tileSize: basemap.tileSize ?? 256, maxzoom: basemap.maxZoom } },
	layers: [{ id: 'base', type: 'raster', source: 'base' }],
});

const pauses = createRequestPauses();

// The error carries the HTTP status (0 = no answer), which the fallback toast turns into an explanation.
const fetchStyleJson = async url => {
	if (pauses.isPaused(url)) throw Object.assign(new Error('Map style request held back after a 429'), { status: 429 });

	let response;
	try {
		response = await fetch(url, { referrerPolicy: REFERRER_POLICY });
	} catch {
		throw Object.assign(new Error('Map style request failed (no connection)'), { status: 0 });
	}
	if (response.status === 429) pauses.pause(url, response.headers.get('Retry-After'));
	if (!response.ok) throw Object.assign(new Error(`Map style request failed (${response.status})`), { status: response.status });

	const style = await response.json();
	// Esri answers an invalid or exhausted token with an error object (its code is the HTTP-like status), not always with an error status.
	if (style?.error?.code) throw Object.assign(new Error(`Map style request failed (${style.error.code})`), { status: Number(style.error.code) });
	return style;
};

const loadEsriStyle = async url => {
	const style = await fetchStyleJson(url);
	if (!Array.isArray(style.layers) || !style.sources) throw new Error('Invalid Esri basemap style');

	return tidyEsriStyle(style);
};

// Esri requires the names of its sources to be visible at all times; only on a narrow screen may those that do not fit wait for a click.
const esriAttribution = (style, name) => {
	const credits = esriSourceCredits(style).map(escapeHtml);
	if (!credits.length) return attributions[name];

	return `${ESRI_POWERED_BY} | ` +
		`<details class="map-attribution-details"><summary>${escapeHtml(t('basemap:sources'))}: ${credits.join(', ')}</summary>` +
		`<div class="map-attribution-sources">${credits.join('<br>')}</div></details>`;
};

const loadVectorStyle = async ({ name, url }) => {
	if (name === ESRI_HYBRID_NAME) {
		const style = await loadEsriStyle(url);
		return { style, attribution: esriAttribution(style, name) };
	}

	const style = await fetchStyleJson(url);
	return { style: mapLanguage === 'local' ? style : localizeMapStyle(style, mapLanguage), attribution: attributions[name] };
};

const vectorStyles = new Map();

export const needsStyleDownload = name => {
	const { group, forbidden } = catalog.byName(name) ?? {};

	return group === 'vector' && !forbidden && !vectorStyles.has(name);
};

// What showing a map takes: { style, attribution, maxZoom }. A downloaded style is kept, one that failed is asked for again.
export const loadBasemap = async name => {
	const basemap = catalog.byName(name);
	const { maxZoom } = basemap;
	if (basemap.forbidden) throw Object.assign(new Error(`Base map "${name}" is not allowed in this country`), { status: FORBIDDEN_STATUS });
	if (basemap.group === 'tiles') return { style: rasterStyle(basemap), attribution: attributions[name], maxZoom };

	if (!vectorStyles.has(name)) vectorStyles.set(name, loadVectorStyle(basemap));
	try {
		return { ...await vectorStyles.get(name), maxZoom };
	} catch (err) {
		vectorStyles.delete(name);
		throw err;
	}
};

// Resolves when everything in view has loaded; rejects with the HTTP status of the failing request when there is one (0 = no answer).
const waitForLoad = (map, name) => new Promise((resolve, reject) => {
	const listeners = [];
	let timer = null;

	const finish = error => {
		clearTimeout(timer);
		for (const [event, handler] of listeners) map.off(event, handler);
		if (error) reject(error);
		else resolve();
	};
	const fail = status => finish(Object.assign(new Error(`Base map "${name}" failed to load`), { status }));

	const listen = (event, handler) => {
		listeners.push([event, handler]);
		map.on(event, handler);
	};

	// Nothing is drawn in a hidden tab, so the time spent there says nothing about the map.
	const startTimer = () => {
		timer = setTimeout(() => {
			if (document.hidden) startTimer();
			else fail(0);
		}, LOAD_TIMEOUT_MS);
	};

	startTimer();
	listen('styledataloading', () => fail());
	listen('error', ({ error }) => fail(error?.status));
	listen('render', () => {
		if (map.isStyleLoaded() && map.areTilesLoaded()) finish();
	});
});

// The zoom of one wheel notch. Half a level would be the worst choice: MapLibre draws tiles from their half-size copy there, which blurs them.
const RASTER_ZOOM_SNAP = 1 / 3;

let shownBasemap = null;

const updatePixelRatio = map => {
	if (potatoMode || !shownBasemap) return;

	const pixelRatio = basemapPixelRatio(shownBasemap, window.devicePixelRatio);
	if (pixelRatio !== map.getPixelRatio()) map.setPixelRatio(pixelRatio);
};

// Browser zoom and moving the window to another screen change the ratio. MapLibre does not follow it once it has been set.
export const followPixelRatio = map => window.addEventListener('resize', () => updatePixelRatio(map));

// A link, a saved view or a vector map may have left the map between the steps. A movement in progress is not interrupted.
const snapZoom = map => {
	const zoom = Math.round(map.getZoom() / RASTER_ZOOM_SNAP) * RASTER_ZOOM_SNAP;
	if (!map.isMoving() && Math.abs(zoom - map.getZoom()) > 0.001) map.setZoom(zoom);
};

// Puts a map loaded with loadBasemap under everything else; settles as waitForLoad does.
export const showBasemap = (map, name, { style, maxZoom }) => {
	shownBasemap = catalog.byName(name);
	const isRaster = shownBasemap.group === 'tiles';
	updatePixelRatio(map);
	map.setMaxZoom(toMaplibreZoomLimits(maxZoom).maxZoom);
	map.setZoomSnap(isRaster ? RASTER_ZOOM_SNAP : 0);
	if (isRaster) snapZoom(map);
	map.setStyle(style, { diff: false });

	return waitForLoad(map, name);
};
