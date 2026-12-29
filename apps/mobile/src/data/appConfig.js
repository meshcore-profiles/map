import { pack, unpack } from 'msgpackr';
import { createElevationProvider, fetchElevationsChunked } from '@meshcore-map/core/elevation-providers';
import { getApiBase, SEFINEK_API } from '../config';
import { readJson, writeJson } from '../storage/files';
import { apiFetch, getJson } from './http';

const CONFIG_PATH = '/api/v1/app-config';
const CONFIG_FILE = 'app-config.json';

// Only a usable answer replaces the saved copy, which is what the app starts with without a network.
const fetchAndSaveConfig = async () => {
	const data = await getJson(`${getApiBase()}${CONFIG_PATH}`);
	if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Unusable app config.');

	writeJson(CONFIG_FILE, data).catch(err => console.warn('App config not saved:', err.message));

	return data;
};

// Used when the server predates /api/v1/app-config (404) or sends only part of it: the tools stay available instead of silently turning off.
const DEFAULT_CONFIG = { features: { terrain: true, coverage: true }, sefinekApi: SEFINEK_API };

const withDefaults = data => ({ ...DEFAULT_CONFIG, ...data, features: { ...DEFAULT_CONFIG.features, ...data?.features }, sefinekApi: data?.sefinekApi ?? DEFAULT_CONFIG.sefinekApi });

export const loadAppConfig = async onSaved => {
	const cached = await readJson(CONFIG_FILE).catch(err => console.warn('Saved app config unavailable:', err.message));
	if (cached) onSaved({ ...withDefaults(cached), isFallback: true });

	try {
		const data = await fetchAndSaveConfig();
		return { ...withDefaults(data), isFallback: !Array.isArray(data.basemaps?.forbidden) };
	} catch (err) {
		console.warn('App config unavailable:', err.message);
		return { ...DEFAULT_CONFIG, isFallback: true };
	}
};

export const getElevations = async (sefinekApi, points, { onProgress, signal } = {}) => {
	const provider = createElevationProvider({ getSefinekApi: () => sefinekApi, pack, unpack, fetchImpl: apiFetch });
	const elevations = await fetchElevationsChunked(provider, points, onProgress, signal);
	if (signal?.aborted) throw new Error('Elevation request canceled.');

	return elevations;
};
