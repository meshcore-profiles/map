// Areas of OpenFreeMap saved by the app for use without a connection: how big a download of an area gets, and how the map is kept pointing at the saved tiles.
import { MAP_PROVIDERS } from './basemap-config.js';

const { openFreeMap } = MAP_PROVIDERS;

export const OFFLINE_DOWNLOAD = openFreeMap.offlineDownload;
export const OFFLINE_STYLE_URL = openFreeMap.maps.light.url;
export const OFFLINE_TILEJSON_URL = openFreeMap.tileJson;

// A running download is checked only now and then, so it is stopped this far short of the provider's size limit.
const STOP_MARGIN_BYTES = 4_000_000;

export const reachesSizeLimit = bytes => bytes > OFFLINE_DOWNLOAD.maxBytes - STOP_MARGIN_BYTES;

// From here on a fast connection could pass the limit between two checks a second apart.
export const nearsSizeLimit = bytes => bytes > OFFLINE_DOWNLOAD.maxBytes / 2;

// The most detailed vector tiles (closer zooms enlarge them), and the least detail still worth saving.
export const MAX_DETAIL_ZOOM = 14;
const MIN_DETAIL_ZOOM = 8;

// The tiled sources of the style. zoomOffset: how much higher than the map zoom the native downloader goes for a source with 256 px tiles.
const SOURCES = [
	{ maxZoom: MAX_DETAIL_ZOOM, zoomOffset: 0 },
	{ maxZoom: 6, zoomOffset: 1 },
];

// Rough stored sizes, only for the estimate shown before a download; the real size is checked against the limit while it runs.
const TILE_BYTES_BY_ZOOM = [250, 250, 250, 250, 250, 250, 200, 200, 180, 150, 100, 70, 50, 45, 45].map(kilobytes => kilobytes * 1000);
// Fonts and icons, which every area brings along.
const RESOURCE_BYTES = 15_000_000;
const ESTIMATE_MARGIN = 0.9;
const MAX_LATITUDE = 85.0511;

const tileX = (lon, zoom) => Math.floor((lon + 180) / 360 * 2 ** zoom);

const tileY = (lat, zoom) => {
	const radians = Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, lat)) * Math.PI / 180;

	return Math.floor((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2 * 2 ** zoom);
};

// bounds: [west, south, east, north].
const tilesAtZoom = ([west, south, east, north], zoom) => {
	const last = 2 ** zoom - 1;
	const clamp = value => Math.min(last, Math.max(0, value));

	return (clamp(tileX(east, zoom)) - clamp(tileX(west, zoom)) + 1) * (clamp(tileY(south, zoom)) - clamp(tileY(north, zoom)) + 1);
};

const measureArea = (bounds, maxZoom) => {
	let tiles = 0;
	let bytes = RESOURCE_BYTES;

	for (const source of SOURCES) {
		for (let zoom = source.zoomOffset; zoom <= Math.min(source.maxZoom, maxZoom + source.zoomOffset); zoom++) {
			const count = tilesAtZoom(bounds, zoom);
			tiles += count;
			bytes += count * TILE_BYTES_BY_ZOOM[zoom];
		}
	}

	return { tiles, bytes };
};

const isArea = bounds => Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite) && bounds[0] < bounds[2] && bounds[1] < bounds[3];

// The most detailed download of the area that stays within the provider's limits: { maxZoom, tiles, bytes }, or null when the area is too large.
export const planOfflineArea = bounds => {
	if (!isArea(bounds)) return null;

	for (let maxZoom = MAX_DETAIL_ZOOM; maxZoom >= MIN_DETAIL_ZOOM; maxZoom--) {
		const { tiles, bytes } = measureArea(bounds, maxZoom);
		if (tiles <= OFFLINE_DOWNLOAD.maxTiles && bytes <= OFFLINE_DOWNLOAD.maxBytes * ESTIMATE_MARGIN) return { maxZoom, tiles, bytes };
	}

	return null;
};

// 'full': street level. 'roads': main and local roads, no street detail. 'overview': the general layout only.
export const detailLevel = maxZoom => {
	if (maxZoom >= MAX_DETAIL_ZOOM) return 'full';

	return maxZoom >= 12 ? 'roads' : 'overview';
};

// The part of a tile address before the coordinates; it carries the data version. null for anything that is not an OpenFreeMap tile address.
const tilePrefix = tileJson => {
	const template = tileJson?.tiles?.[0];

	return typeof template === 'string' && (/^https:\/\/tiles\.openfreemap\.org\/[\w/.-]+\/\{z\}\//).test(template) ? template.slice(0, template.indexOf('{z}')) : null;
};

export const isTileJson = tileJson => tilePrefix(tileJson) !== null;

// The style with the tile addresses written into it. The native map then never asks for the TileJSON, whose weekly new version would leave the saved
// tiles (kept under the old address) unused.
export const pinStyle = (style, tileJson) => {
	const { tiles, minzoom, maxzoom, bounds, attribution } = tileJson;

	return { ...style, sources: { ...style.sources, [openFreeMap.tileSource]: { type: 'vector', tiles, minzoom, maxzoom, bounds, attribution } } };
};

// A rewrite of network requests from the pinned tile address to the current one, so tiles not saved yet come from the data the provider serves now
// while the cache keeps one address. null when there is nothing to rewrite.
export const tileVersionRewrite = (pinned, current) => {
	const from = tilePrefix(pinned);
	const to = tilePrefix(current);
	if (!from || !to || from === to) return null;

	return { find: from.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), replace: to };
};
