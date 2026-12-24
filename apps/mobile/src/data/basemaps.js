import { MAP_PROVIDERS } from '@meshcore-map/core/basemap-config';
import { createBasemapCatalog, rasterTileUrls } from '@meshcore-map/core/basemaps';
import darkStyle from '@meshcore-map/core/openfreemap-dark.json';
import topoStyle from '@meshcore-map/core/opentopomap.json';
import { SITES } from '@meshcore-map/core/sites';

const BUNDLED_STYLES = { '/core/openfreemap-dark.json': darkStyle, '/core/opentopomap.json': topoStyle };

// Raster styles carry no fonts, and the node layers draw text (cluster counts, client initials). Without `glyphs` a single text layer makes the
// whole source render nothing, so the glyph server of OpenFreeMap (which has the "Noto Sans" stacks used in NodeLayer) is attached.
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

// A template with {r} has "@2x" tiles: they are 512 px, which MapLibre addresses one zoom level lower, so on a phone screen (2-3x density) they stay sharp.
// "volatile": the native map neither stores these tiles nor reads them from its cache, for maps whose data may not stay on the device.
const rasterStyle = (basemap, attribution) => {
	const { url, maxZoom, tileSize = 256, onlineOnly } = basemap;
	const retina = url.includes('{r}');
	const tiles = rasterTileUrls(basemap, '@2x');

	return {
		version: 8,
		glyphs: GLYPHS_URL,
		sources: { base: { type: 'raster', tiles, tileSize: retina ? 512 : tileSize, maxzoom: retina ? maxZoom - 1 : maxZoom, attribution, volatile: onlineOnly } },
		layers: [{ id: 'base', type: 'raster', source: 'base' }],
	};
};

// Whether showing a map has to wait for an answer of its provider: a style to download, or the TileJSON of a bundled one.
export const needsRequest = ({ style, tileJson }) => typeof style === 'string' || Boolean(tileJson);

// keys: the user's own basemap API keys (none means only the maps that need no key). The native map caches tiles on disk: maps whose data may not stay there
// are shown without storing (raster styles here, vector ones when they are loaded: useBasemap.js).
export const createBasemaps = (keys, region, mapLanguage, attributions = {}, prefetches = false) => {
	const site = SITES[region];
	const catalog = createBasemapCatalog({ ...keys, maptilerHybridMapId: site.maptilerHybridMapId, mapLanguage, cachesTiles: true, prefetches });
	const all = catalog.basemaps.map(basemap => {
		if (basemap.group === 'tiles') return { ...basemap, style: rasterStyle(basemap, attributions[basemap.name]) };

		const bundled = BUNDLED_STYLES[basemap.url];

		return bundled ? { ...basemap, style: bundled, tileJson: MAP_PROVIDERS[basemap.provider].tileJson } : { ...basemap, style: basemap.url };
	});

	return { ...catalog, all, byName: name => all.find(basemap => basemap.name === name) };
};
