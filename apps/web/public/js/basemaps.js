/* global L */
import { createBasemapCatalog, ESRI_HYBRID_NAME, mergeApiKeys } from '/core/basemaps.js';
import { localizeMapStyle } from '/core/map-language.js';
import { ESRI_POWERED_BY, esriSourceCredits, tidyEsriStyle } from '/core/vector-styles.js';
import { loadCustomApiKeys } from './api-keys.js';
import { potatoMode, readMapLanguage } from './preferences.js';
import { t, tRaw } from './i18n.js';
import { escapeHtml } from './pathtools.js';

const mapLanguage = readMapLanguage() || window.MAP_CONFIG.mapLanguage || 'local';

// Names, URLs, default and fallback order are shared with the mobile app (packages/core/src/basemaps.js). Keys the visitor entered replace the server's.
const catalog = createBasemapCatalog({
	...mergeApiKeys({
		esriApiKey: window.MAP_CONFIG.esriApiKey,
		cartoApiKey: window.MAP_CONFIG.cartoApiKey,
		maptilerApiKey: window.MAP_CONFIG.maptilerApiKey,
	}, loadCustomApiKeys()),
	maptilerHybridMapId: window.MAP_CONFIG.maptilerHybridMapId,
	mapLanguage,
});
const maplibreBaseMapOptions = Object.fromEntries(catalog.basemaps
	.filter(basemap => basemap.group === 'vector')
	.map(basemap => [basemap.name, { style: basemap.url, maxZoom: basemap.maxZoom }]));

// The keys are restricted by referrer, and the page's policy can be overridden on the way (a proxy setting same-origin), which would send none.
const REFERRER_POLICY = 'strict-origin-when-cross-origin';

const createTileLayer = ({ url, maxZoom, subdomains, tileSize }) => L.tileLayer(url, {
	maxZoom,
	referrerPolicy: REFERRER_POLICY,
	...(subdomains ? { subdomains } : {}),
	...(tileSize === 512 ? { tileSize, zoomOffset: -1, minZoom: 1 } : {}),
});

const tileBaseMaps = Object.fromEntries(catalog.basemaps
	.filter(basemap => basemap.group === 'tiles')
	.map(basemap => [basemap.name, createTileLayer(basemap)]));
const maplibreBaseMaps = {};
const maplibreBaseMapPromises = {};

const baseMapAttributions = tRaw('basemap:attribution');
const baseMapInfo = tRaw('basemap:info');

let maplibreLoadPromise = null;
const loadMaplibreGL = () => {
	if (maplibreLoadPromise) return maplibreLoadPromise;

	if (!document.getElementById('maplibre-stylesheet')) {
		const stylesheet = document.createElement('link');
		stylesheet.id = 'maplibre-stylesheet';
		stylesheet.rel = 'stylesheet';
		stylesheet.href = '/vendor/maplibre/maplibre-gl.css';
		document.head.appendChild(stylesheet);
	}

	maplibreLoadPromise = import('/vendor/maplibre/leaflet-maplibre-gl.mjs')
		.catch(err => {
			maplibreLoadPromise = null;
			throw err;
		});

	return maplibreLoadPromise;
};

// The error carries the HTTP status (0 = no answer), which the fallback toast turns into an explanation.
const fetchStyleJson = async url => {
	let response;
	try {
		response = await fetch(url, { referrerPolicy: REFERRER_POLICY });
	} catch {
		throw Object.assign(new Error('Map style request failed (no connection)'), { status: 0 });
	}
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

const getMaplibreBaseMapLayer = async name => {
	if (maplibreBaseMaps[name]) return maplibreBaseMaps[name];
	if (!maplibreBaseMapPromises[name]) {
		maplibreBaseMapPromises[name] = (async () => {
			await loadMaplibreGL();
			const options = { ...maplibreBaseMapOptions[name] };
			if (name === ESRI_HYBRID_NAME) {
				options.style = await loadEsriStyle(options.style);
				const sources = esriSourceCredits(options.style);
				options.esriAttribution = `${ESRI_POWERED_BY} | ` +
					`<details class="map-attribution-details"><summary>${escapeHtml(t('basemap:sources'))}</summary>` +
					`<div class="map-attribution-sources">${sources.map(escapeHtml).join('<br>')}</div></details>`;
			} else if (mapLanguage !== 'local') {
				options.style = localizeMapStyle(await fetchStyleJson(options.style), mapLanguage);
			}
			const layer = L.maplibreGL({ attributionControl: false, transformRequest: url => ({ url, referrerPolicy: REFERRER_POLICY }), ...options, ...(potatoMode && { pixelRatio: 1 }) });
			maplibreBaseMaps[name] = layer;
			return layer;
		})().finally(() => {
			delete maplibreBaseMapPromises[name];
		});
	}
	return maplibreBaseMapPromises[name];
};

export {
	catalog,
	maplibreBaseMapOptions,
	tileBaseMaps,
	maplibreBaseMaps,
	baseMapAttributions,
	baseMapInfo,
	getMaplibreBaseMapLayer
};
