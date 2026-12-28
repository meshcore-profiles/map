// Data of the two public sites that the website, its server config (apps/web/config/sites.js) and the mobile app all need.
// Keyed by region: 'pl' is the Polish site, 'all' the global one.
export const GITHUB_URL = 'https://github.com/meshcore-profiles/map';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.sefinek.meshcoremap';

const policyUrl = (page, language) => `https://sefinek.net${language === 'pl' ? '/pl' : ''}/projects/meshcore/map/${page}`;

export const termsUrl = language => policyUrl('terms-of-service', language);
export const sitePrivacyUrl = language => policyUrl('privacy-policy', language);
export const appPrivacyUrl = language => policyUrl('mobile-app/privacy-policy', language);

export const SITES = {
	pl: {
		region: 'pl',
		defaultRegion: 'pl',
		origin: 'https://mapa.meshcorepolska.org',
		defaultRadio: 'EU/UK (Narrow)',
		defaultView: { lat: 52.1537, lon: 19.3250, zoom: 7 },
		// [west, south, east, north] of the area the region covers; the global one has none.
		bounds: [14.07, 49.0, 24.15, 54.9],
		mapLanguage: 'pl',
		maptilerHybridMapId: '01a2184a-c31a-711b-822f-03cdb53ef889',
		addNodeUrl: 'https://docs.meshcorepolska.org/faq#512-jak-dodac-wezel-do-mapy-meshcore',
		brandName: 'MeshCore Polska',
		brandAccent: 'Polska',
		brandUrl: 'https://meshcorepolska.org',
		logo: 'https://meshcorepolska.org/images/brand/logo-1-80.jpg',
		icon192: 'https://meshcorepolska.org/images/logo/android-chrome-192x192.png',
		mobileLogo: 'https://meshcorepolska.org/images/logo/app-logo-192x192.png',
	},
	all: {
		region: 'all',
		defaultRegion: 'all',
		origin: 'https://map.meshcoreprofiles.com',
		defaultRadio: 'USA/Canada (Recommended)',
		defaultView: { lat: 29.9836, lon: 7.0313, zoom: 3 },
		mapLanguage: 'local',
		maptilerHybridMapId: '01a21852-1709-7f17-bcf2-2ed39e14754b',
		addNodeUrl: 'https://github.com/meshcore-dev/MeshCore/blob/main/docs/faq.md#512-q-how-do-i-add-a-node-to-the-meshcore-map',
		brandName: 'MeshCore Map',
		brandAccent: '',
		brandUrl: 'https://meshcoreprofiles.com',
		logo: '/images/logo/icon-16.svg',
		icon192: '/images/logo/android-chrome-192x192.png',
	},
};

export const REGIONS = Object.keys(SITES);

// Links, saved views, clustering and the zoom limits of basemaps count levels for 256 px tiles, MapLibre for 512 px ones, so the same view is one level lower there.
export const toMaplibreZoom = zoom => zoom - 1;
export const fromMaplibreZoom = zoom => zoom + 1;
export const toMaplibreView = ({ lat, lon, zoom }) => ({ center: [lon, lat], zoom: toMaplibreZoom(zoom) });

// The closest zoom of any view, also in links and saved views.
export const MAX_VIEW_ZOOM = 22;

// The website's zoom limits in MapLibre's levels; basemapMaxZoom is the deepest level the basemap has tiles for.
export const toMaplibreZoomLimits = (basemapMaxZoom = 20) => ({ minZoom: 1, maxZoom: toMaplibreZoom(basemapMaxZoom) });

// How far out of the region's default view still counts as looking at it (a narrow screen shows the whole country at a lower zoom).
const REGION_ZOOM_SLACK = 1.5;

// Whether a MapLibre view (center: [lon, lat]) already looks at the region, so there is no reason to move the map there.
export const isViewInRegion = ({ bounds, defaultView }, { center: [lon, lat], zoom }) => {
	if (!bounds) return true;

	const [west, south, east, north] = bounds;

	return lon >= west && lon <= east && lat >= south && lat <= north && zoom >= toMaplibreView(defaultView).zoom - REGION_ZOOM_SLACK;
};

// Map scope for a device locale tag ("pl-PL", "en_PL", "pl"): Poland for the PL region (or a bare Polish language), the worldwide map otherwise.
// Like the two sites, which each default to one scope; here the device region picks it.
export const regionForLocale = tag => {
	const [language, ...subtags] = String(tag ?? '').split(/[-_]/);
	const extension = subtags.findIndex(subtag => subtag.length === 1);
	const region = (extension === -1 ? subtags : subtags.slice(0, extension)).find(subtag => (/^[A-Za-z]{2}$/).test(subtag));

	if (region) return region.toUpperCase() === 'PL' ? 'pl' : 'all';
	return language.toLowerCase() === 'pl' ? 'pl' : 'all';
};
