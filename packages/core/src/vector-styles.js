const ESRI_ROADS_MIN_ZOOM = 12;
const ESRI_ROAD_LAYER = (/^Road(?:[ /]|$)|^Exit$/);
const PATTERNS = ['background-pattern', 'fill-pattern', 'fill-extrusion-pattern', 'line-pattern'];
const TILEJSON_FIELDS = ['tiles', 'minzoom', 'maxzoom', 'bounds', 'scheme', 'attribution'];

const without = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));

const ESRI_IMAGERY_MAX_ZOOM = 18;

// Some Esri services name their data in "copyrightText" only, a field the map libraries do not know.
const tidyEsriSource = ({ copyrightText, attribution = copyrightText, ...source }) => ({
	...without(source, ...(source.tiles?.length ? ['url'] : [])),
	...(attribution && { attribution }),
	// Closer pictures are missing in many places, so a view closer than that enlarges these.
	...(source.type === 'raster' && { maxzoom: Math.min(source.maxzoom ?? ESRI_IMAGERY_MAX_ZOOM, ESRI_IMAGERY_MAX_ZOOM) }),
});

// A copy of an Esri style with roads from the closer zooms only, and sources that need no second request for what they already carry.
export const tidyEsriStyle = style => ({
	...style,
	layers: style.layers.map(layer => ESRI_ROAD_LAYER.test(layer['source-layer'] || '') ? { ...layer, minzoom: Math.max(layer.minzoom || 0, ESRI_ROADS_MIN_ZOOM - 1) } : layer),
	sources: Object.fromEntries(Object.entries(style.sources).map(([id, source]) => [id, tidyEsriSource(source)])),
});

// Esri requires "Powered by Esri" and the credits of the data, which its style lists per source. The list is empty when the style names none.
export const ESRI_POWERED_BY = 'Powered by <a href="https://www.esri.com/">Esri</a>';

export const esriSourceCredits = style => [...new Set(Object.values(style.sources).map(source => source.attribution).filter(Boolean))];

const fontFor = layer => {
	const asked = JSON.stringify(layer.layout['text-font'] ?? '');
	if ((/bold/i).test(asked)) return 'Noto Sans Bold';

	return (/italic/i).test(asked) ? 'Noto Sans Italic' : 'Noto Sans Regular';
};

// A layer without anything taken from the sprite and with the replacement fonts; null when nothing of it is left to draw.
const withoutProviderAssets = layer => {
	const next = layer.paint ? { ...layer, paint: without(layer.paint, ...PATTERNS) } : layer;
	if (layer.type !== 'symbol') return next;

	const layout = without(layer.layout ?? {}, 'icon-image');
	if (layout['text-field'] === undefined) return null;

	return { ...next, layout: { ...layout, 'text-font': [fontFor(layer)] } };
};

// For a client that keeps what the native map downloads, and a map whose data may not stay on the device. "volatile" covers tiles only, so the rest of
// what the map would fetch from the provider has to go: TileJSON is read by the caller (loadDocument, which must not store it) and written into the
// source, the fonts come from another server ("glyphs", which has the Noto Sans stacks), and the sprite is dropped together with the icons it holds.
// Without "glyphs" the look stays as the provider made it: MapTiler forbids changing its maps, so its fonts and icons may stay on the device.
export const toUnstoredStyle = async (style, { glyphs, loadDocument }) => {
	const sources = await Promise.all(Object.entries(style.sources).map(async ([id, { url, ...source }]) => {
		if (!url || source.tiles?.length) return [id, { ...source, volatile: true }];

		const tileJson = await loadDocument(url);
		if (!tileJson?.tiles?.length) throw new Error(`Map source "${id}" lists no tiles`);

		const described = Object.fromEntries(TILEJSON_FIELDS.filter(field => tileJson[field] !== undefined).map(field => [field, tileJson[field]]));
		// Relative tile addresses start from the document that lists them; the braces of the template must survive.
		described.tiles = tileJson.tiles.map(tile => decodeURI(new URL(tile, url).href));

		return [id, { ...source, ...described, volatile: true }];
	}));
	const unstored = { ...style, sources: Object.fromEntries(sources) };
	if (!glyphs) return unstored;

	return { ...without(unstored, 'sprite'), glyphs, layers: style.layers.map(withoutProviderAssets).filter(Boolean) };
};
