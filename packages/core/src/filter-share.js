import { CLUSTERING_ZOOM, NODE_TYPES, parseDay } from './nodes.js';
import { RADIO_FILTER_KEYS } from './radio-filter-utils.js';
import { REGIONS } from './sites.js';

const MAX_LIST_ITEMS = 200;
const RADIO_TOKEN_PATTERN = /^(?:\d{1,5}(?:\.\d{1,3})?|unknown)$/;

const SHARE_KEYS = ['types', 'updated', 'added', 'cluster', 'region', ...RADIO_FILTER_KEYS];

const parseList = (value, isValid) => {
	const items = String(value).split(',').map(item => item.trim()).filter(isValid);

	return [...new Set(items)].slice(0, MAX_LIST_ITEMS);
};

const parseDate = value => Number.isNaN(parseDay(value)) ? '' : value;

export const buildFilterParams = (state, { includeRegion = false } = {}) => {
	const params = new URLSearchParams();

	if (state.nodeFilter.length !== NODE_TYPES.length) params.set('types', state.nodeFilter.join(','));

	for (const key of RADIO_FILTER_KEYS) {
		const selection = state.radioFilters[key];
		if (selection !== null) params.set(key, selection.join(','));
	}

	if (state.fromDate) params.set('updated', state.fromDate);
	if (state.fromInsertDate) params.set('added', state.fromInsertDate);
	if (state.clusteringZoom !== CLUSTERING_ZOOM.default) params.set('cluster', state.clusteringZoom);
	if (includeRegion) params.set('region', state.region);

	return params;
};

export const parseSharedFilters = params => {
	if (!SHARE_KEYS.some(key => key in params)) return null;

	const radioFilters = {};
	for (const key of RADIO_FILTER_KEYS) {
		if (key in params) radioFilters[key] = parseList(params[key], item => RADIO_TOKEN_PATTERN.test(item));
	}

	const clusteringZoom = Number(params.cluster);
	const validZoom = Number.isInteger(clusteringZoom)
		&& clusteringZoom >= CLUSTERING_ZOOM.min
		&& clusteringZoom <= CLUSTERING_ZOOM.max;

	return {
		nodeFilter: 'types' in params ? parseList(params.types, item => NODE_TYPES.includes(item)) : [...NODE_TYPES],
		radioFilters,
		fromDate: parseDate(params.updated ?? ''),
		fromInsertDate: parseDate(params.added ?? ''),
		clusteringZoom: validZoom ? clusteringZoom : CLUSTERING_ZOOM.default,
		region: REGIONS.includes(params.region) ? params.region : null,
	};
};
