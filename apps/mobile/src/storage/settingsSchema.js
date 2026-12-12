import { normalizeBasemapSelection, sanitizeCustomApiKeys } from '@meshcore-map/core/basemaps';
import { sanitizeLocation } from '@meshcore-map/core/home-location';
import { DEFAULT_PATH_HASH_SIZE, MEASURE_LABEL_MODES, PATH_HASH_SIZES } from '@meshcore-map/core/measure';
import { normalizeMapLanguage } from '@meshcore-map/core/map-language';
import { CLUSTERING_ZOOM, createDefaultFilters } from '@meshcore-map/core/nodes';
import { regionForLocale } from '@meshcore-map/core/sites';

// What the app keeps in its settings and how a saved copy is read back. locale: the phone's BCP 47 tag.
export const createDefaultSettings = locale => ({
	onboardingDone: false,
	location: null,
	region: regionForLocale(locale),
	language: 'auto',
	// The map the user chose; null follows the default.
	basemap: null,
	apiKeys: {},
	// Language of the place names on the vector maps; null follows the region.
	mapLanguage: null,
	rotateTilt: false,
	haptics: true,
	showAddButton: false,
	// The badge on the map telling where the shown position of the user comes from.
	showLocationBadge: false,
	closeFiltersOnApply: true,
	// Whether error reports may be sent; null until the user has answered, and nothing is sent until then.
	errorReportingConsent: null,
	// The developer tools of the settings, unlocked by tapping the version seven times.
	developer: false,
	coverageStyle: 'tiles',
	// How the distance measurement labels its points, and the hash size of the MeshCore path it builds.
	measureLabelMode: 'name',
	measureHashSize: DEFAULT_PATH_HASH_SIZE,
	filters: createDefaultFilters(),
});

// Earlier versions saved "errorReporting", on by default: its true is nobody's consent, its false was the user's refusal.
const readConsent = saved => {
	if (typeof saved?.errorReportingConsent === 'boolean') return saved.errorReportingConsent;

	return saved?.errorReporting === false ? false : null;
};

export const sanitizeSettings = (saved, locale) => {
	const defaults = createDefaultSettings(locale);
	const filters = { ...defaults.filters, ...saved?.filters };

	return {
		// Existing installations without this field predate onboarding and can open the map directly.
		onboardingDone: saved ? saved.onboardingDone !== false : false,
		location: sanitizeLocation(saved?.location),
		// First launch (or an unusable value): the scope follows the device region, like each site defaults to its own.
		region: saved?.region === 'all' || saved?.region === 'pl' ? saved.region : defaults.region,
		language: ['auto', 'pl', 'en'].includes(saved?.language) ? saved.language : 'auto',
		basemap: normalizeBasemapSelection(saved?.basemap),
		apiKeys: sanitizeCustomApiKeys(saved?.apiKeys),
		mapLanguage: normalizeMapLanguage(saved?.mapLanguage),
		rotateTilt: saved?.rotateTilt === true,
		haptics: saved?.haptics !== false,
		showAddButton: saved?.showAddButton === true,
		showLocationBadge: saved?.showLocationBadge === true,
		closeFiltersOnApply: saved?.closeFiltersOnApply !== false,
		errorReportingConsent: readConsent(saved),
		developer: saved?.developer === true,
		coverageStyle: saved?.coverageStyle === 'lines' ? 'lines' : 'tiles',
		measureLabelMode: MEASURE_LABEL_MODES.includes(saved?.measureLabelMode) ? saved.measureLabelMode : defaults.measureLabelMode,
		measureHashSize: PATH_HASH_SIZES.includes(saved?.measureHashSize) ? saved.measureHashSize : defaults.measureHashSize,
		filters: {
			...filters,
			radioFilters: { ...defaults.filters.radioFilters, ...filters.radioFilters },
			clusteringZoom: Number.isInteger(filters.clusteringZoom) ? Math.min(CLUSTERING_ZOOM.max, Math.max(CLUSTERING_ZOOM.min, filters.clusteringZoom)) : CLUSTERING_ZOOM.default,
		},
	};
};
