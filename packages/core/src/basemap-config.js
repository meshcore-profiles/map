// The configuration of the base maps shared by the website and the mobile app: who provides them, what their terms allow, and the maps themselves.
// The logic that works on it is in basemaps.js.

// "permanentCache": the map data a client has shown may stay on the device for good. A client that keeps tiles (the app) never deletes them, so without this
//                   flag it shows the map without storing it (online only).
// "offline": the app may advertise use without a connection when the provider's terms explicitly permit it.
// "forbidsPrefetch": no tiles may be fetched ahead of the view, so a client that cannot stop doing that leaves the provider out.
// "terms": where the flags come from, last checked in December 2026. Check there again before changing a flag.
export const MAP_PROVIDERS = {
	// The product terms (E300, November 2026) grant no right to keep basemap data, so the app does not store it.
	esri: { permanentCache: false, offline: false, hosts: ['arcgis.com'], terms: 'https://www.esri.com/legal/scope-of-use', apiKey: { id: 'esriApiKey', name: 'Esri', url: 'https://location.arcgis.com' } },
	// "logo": shown in a bottom corner of the map next to the credits; MapTiler requires it on its free plan:
	// https://docs.maptiler.com/guides/map-design/attribution/add-attribution/
	// Section 5.7: a temporary cache on the end user's device is allowed, with no stated time limit; bulk downloading is not (6.3). Offline use is not mentioned.
	// The free plan is for non-commercial use only (1.2).
	maptiler: { permanentCache: true, offline: false, hosts: ['maptiler.com'], terms: 'https://www.maptiler.com/terms/cloud/', apiKey: { id: 'maptilerApiKey', name: 'MapTiler', url: 'https://cloud.maptiler.com/account/keys' }, logo: { id: 'maptiler', src: 'https://api.maptiler.com/resources/logo.svg', url: 'https://www.maptiler.com', alt: 'MapTiler logo', width: 67, height: 20 } },
	// Section 9.c: map content may stay on a device for 30 days at most, so the app does not store it at all.
	carto: { permanentCache: false, offline: false, hosts: ['cartocdn.com'], terms: 'https://carto.com/legal/basemap-terms/', apiKey: { id: 'cartoApiKey', name: 'CARTO', url: 'https://carto.com/basemaps/apikey' } },
	// Viewed tiles must be cached as their headers say, but "offline use is not permitted".
	osm: { permanentCache: true, offline: false, forbidsPrefetch: true, hosts: ['openstreetmap.org'], terms: 'https://operations.osmfoundation.org/policies/tiles/' },
	// Free, non-profit apps with their own User-Agent; nothing about offline use.
	// CyclOSM states a fair use policy that points to the one of OpenStreetMap.
	osmFrance: { permanentCache: true, offline: false, forbidsPrefetch: true, hosts: ['openstreetmap.fr'], terms: 'https://www.openstreetmap.fr/usage/' },
	// Apps are fine without bulk downloading; nothing about offline use. The vector map also takes heights from Mapterhorn, which is open data and states
	// no rules for its tile server.
	openTopoMap: { permanentCache: true, offline: false, hosts: ['opentopomap.org', 'mapterhorn.com'], terms: 'https://opentopomap.org/about' },
	// Nothing about keeping tiles on a device, so the app does not store them. The operator asks to be told about apps that use the server.
	versaTiles: { permanentCache: false, offline: false, hosts: ['versatiles.org'], terms: 'https://versatiles.org/terms/' },
	// Allows even deliberate offline downloads: started by the user, each within "offlineDownload", with a User-Agent identifying the app. Larger areas are
	// saved as several separate downloads.
	openFreeMap: { permanentCache: true, offline: true, hosts: ['openfreemap.org'], terms: 'https://openfreemap.org/tos/', offlineDownload: { maxTiles: 3000, maxBytes: 50_000_000, parallelRequests: 4 } },
};

export const BASEMAP_CATEGORIES = ['maps', 'satellite', 'terrain', 'specialty'];

export const ESRI_HYBRID_NAME = 'Esri Hybrid';
export const MAPTILER_HYBRID_NAME = 'MapTiler Hybrid';
export const MAPTILER_OUTDOOR_NAME = 'MapTiler Outdoor';
export const CARTO_DARK_NAME = 'CartoDB Dark';
export const CARTO_POSITRON_NAME = 'CartoDB Positron';
export const OPENSTREETMAP_NAME = 'OpenStreetMap';
export const OPENFREEMAP_NAME = 'OpenFreeMap';

export const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
// The TileJSON behind the "openmaptiles" source of that style; the tile address in it carries the data version and changes every week.
export const OPENFREEMAP_TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_TILE_SOURCE = 'openmaptiles';

// group 'tiles': raster tiles (tileSize 512 means "@2x" tiles addressed one zoom level lower), group 'vector': a style document URL.
// "localizedByUrl": the address asks for the label language, so the style is not translated afterward.
// A map of a provider with an apiKey needs that key among the catalog options. {r} marks where "@2x" goes in the address of a sharper tile.
export const BASEMAP_DEFINITIONS = [
	{ name: OPENSTREETMAP_NAME, provider: 'osm', category: 'maps', group: 'tiles', maxZoom: 19, url: () => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' },
	{ name: OPENFREEMAP_NAME, provider: 'openFreeMap', category: 'maps', group: 'vector', maxZoom: 20, url: () => OPENFREEMAP_STYLE_URL },
	{ name: 'OpenFreeMap Dark', provider: 'openFreeMap', category: 'maps', group: 'vector', maxZoom: 20, url: () => 'https://tiles.openfreemap.org/styles/dark' },
	{ name: 'VersaTiles', provider: 'versaTiles', category: 'maps', group: 'vector', maxZoom: 20, url: () => 'https://tiles.versatiles.org/assets/styles/colorful/style.json' },
	{ name: 'VersaTiles Dark', provider: 'versaTiles', category: 'maps', group: 'vector', maxZoom: 20, url: () => 'https://tiles.versatiles.org/assets/styles/colorful-dark/style.json' },
	{ name: CARTO_POSITRON_NAME, provider: 'carto', category: 'maps', group: 'tiles', maxZoom: 20, subdomains: 'abcd', url: ({ cartoApiKey }) => `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoApiKey)}` },
	{ name: CARTO_DARK_NAME, provider: 'carto', category: 'maps', group: 'tiles', maxZoom: 20, subdomains: 'abcd', url: ({ cartoApiKey }) => `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoApiKey)}` },

	{ name: ESRI_HYBRID_NAME, provider: 'esri', category: 'satellite', group: 'vector', maxZoom: 18, localizedByUrl: true, url: ({ esriApiKey, mapLanguage }) => `https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery?language=${encodeURIComponent(mapLanguage)}&token=${encodeURIComponent(esriApiKey)}` },
	{ name: MAPTILER_HYBRID_NAME, provider: 'maptiler', category: 'satellite', group: 'vector', maxZoom: 20, url: ({ maptilerHybridMapId, maptilerApiKey }) => `https://api.maptiler.com/maps/${maptilerHybridMapId}/style.json?key=${encodeURIComponent(maptilerApiKey)}` },

	{ name: 'OpenTopoMap', provider: 'openTopoMap', category: 'terrain', group: 'tiles', maxZoom: 17, subdomains: 'abc', url: () => 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png' },
	{ name: 'OpenTopoMap Vector (Europe)', provider: 'openTopoMap', category: 'terrain', group: 'vector', maxZoom: 19, url: () => '/core/opentopomap.json' },
	{ name: 'MapTiler Topo', provider: 'maptiler', category: 'terrain', group: 'vector', maxZoom: 20, url: ({ maptilerApiKey }) => `https://api.maptiler.com/maps/topo-v4/style.json?key=${encodeURIComponent(maptilerApiKey)}` },
	{ name: 'MapTiler Topo Dark', provider: 'maptiler', category: 'terrain', group: 'vector', maxZoom: 20, url: ({ maptilerApiKey }) => `https://api.maptiler.com/maps/topo-v4-dark/style.json?key=${encodeURIComponent(maptilerApiKey)}` },
	{ name: MAPTILER_OUTDOOR_NAME, provider: 'maptiler', category: 'terrain', group: 'tiles', maxZoom: 20, tileSize: 512, url: ({ maptilerApiKey }) => `https://api.maptiler.com/maps/outdoor-v4/{z}/{x}/{y}.jpg?key=${encodeURIComponent(maptilerApiKey)}` },

	{ name: 'CyclOSM', provider: 'osmFrance', category: 'specialty', group: 'tiles', maxZoom: 20, subdomains: 'abc', url: () => 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png' },
	{ name: 'Humanitarian OSM', provider: 'osmFrance', category: 'specialty', group: 'tiles', maxZoom: 20, subdomains: 'abc', url: () => 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png' },
];

// The orders of preference: the first available map is the default, and a map that fails is replaced by the next one. Each list contains maps
// that need no key, so a rejected key or an exhausted quota never leaves the map empty.
// The website: the keyed maps first (OpenStreetMap: allowed for interactive viewing with an identifying User-Agent; OpenFreeMap: free, no key).
export const WEB_BASEMAP_PRIORITY = [ESRI_HYBRID_NAME, MAPTILER_HYBRID_NAME, CARTO_DARK_NAME, OPENSTREETMAP_NAME, OPENFREEMAP_NAME];
// The app has to work without a connection: OpenFreeMap first, the only map whose terms allow saving areas on the device (and it needs no key), then the
// maps whose viewed tiles may stay there, and last those shown online only.
export const APP_BASEMAP_PRIORITY = [OPENFREEMAP_NAME, MAPTILER_HYBRID_NAME, OPENSTREETMAP_NAME, CARTO_DARK_NAME];
