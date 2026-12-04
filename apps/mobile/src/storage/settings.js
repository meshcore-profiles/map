import { normalizeBasemapSelection, sanitizeCustomApiKeys } from '@meshcore-map/core/basemaps';
import { DEFAULT_ELEVATION_SOURCE, normalizeElevationSource } from '@meshcore-map/core/elevation-providers';
import { normalizeMapLanguage } from '@meshcore-map/core/map-language';
import { CLUSTERING_ZOOM, createDefaultFilters } from '@meshcore-map/core/nodes';
import { regionForLocale } from '@meshcore-map/core/sites';
import { deviceLocale } from '../i18n/deviceLocale';
import { readJson, writeJson } from './files';

const FILE = 'settings.json';

export const createDefaultSettings = () => ({
	region: regionForLocale(deviceLocale()),
	language: 'auto',
	// The map the user chose; null follows the default.
	basemap: null,
	apiKeys: {},
	// Language of the place names on the vector maps; null follows the region.
	mapLanguage: null,
	rotateTilt: false,
	haptics: true,
	showAddButton: true,
	closeFiltersOnApply: true,
	errorReporting: true,
	elevationSource: DEFAULT_ELEVATION_SOURCE,
	coverageStyle: 'tiles',
	filters: createDefaultFilters(),
});

const sanitize = saved => {
	const defaults = createDefaultSettings();
	const filters = { ...defaults.filters, ...saved?.filters };

	return {
		// First launch (or an unusable value): the scope follows the device region, like each site defaults to its own.
		region: saved?.region === 'all' || saved?.region === 'pl' ? saved.region : defaults.region,
		language: ['auto', 'pl', 'en'].includes(saved?.language) ? saved.language : 'auto',
		basemap: normalizeBasemapSelection(saved?.basemap),
		apiKeys: sanitizeCustomApiKeys(saved?.apiKeys),
		mapLanguage: normalizeMapLanguage(saved?.mapLanguage),
		rotateTilt: saved?.rotateTilt === true,
		haptics: saved?.haptics !== false,
		showAddButton: saved?.showAddButton !== false,
		closeFiltersOnApply: saved?.closeFiltersOnApply !== false,
		errorReporting: saved?.errorReporting !== false,
		elevationSource: normalizeElevationSource(saved?.elevationSource),
		coverageStyle: saved?.coverageStyle === 'lines' ? 'lines' : 'tiles',
		filters: {
			...filters,
			radioFilters: { ...defaults.filters.radioFilters, ...filters.radioFilters },
			clusteringZoom: Number.isInteger(filters.clusteringZoom) ? Math.min(CLUSTERING_ZOOM.max, Math.max(CLUSTERING_ZOOM.min, filters.clusteringZoom)) : CLUSTERING_ZOOM.default,
		},
	};
};

export const loadSettings = async () => sanitize(await readJson(FILE));

export const saveSettings = settings => writeJson(FILE, settings);
