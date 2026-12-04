import { useEffect, useState } from 'react';
import { pack, unpack } from 'msgpackr';
import { createElevationProviders, DEFAULT_ELEVATION_SOURCE, fetchElevationsChunked } from '@meshcore-map/core/elevation-providers';
import { normalizeRadioPresets } from '@meshcore-map/core/presets';
import { API_BASE, SEFINEK_API } from '../config';
import { readJson, writeJson } from '../storage/files';
import { apiFetch, withTimeout } from './http';

const CONFIG_PATH = '/api/v1/app-config';
const CONFIG_FILE = 'app-config.json';
const PRESETS_FILE = 'radio-presets.json';

const getJson = path => withTimeout(async signal => {
	const res = await apiFetch(`${API_BASE}${path}`, { signal });
	if (!res.ok) throw new Error(`${path} returned ${res.status}`);

	return (await res.json()).data;
});

const fetchAndSave = async (path, file) => {
	const data = await getJson(path);
	writeJson(file, data).catch(err => console.warn(`${file} not saved:`, err.message));

	return data;
};

// Used when the server predates /api/v1/app-config (404) or sends only part of it: the tools stay available instead of silently turning off.
const DEFAULT_CONFIG = { features: { terrain: true, coverage: true }, sefinekApi: SEFINEK_API };

const withDefaults = data => ({ ...DEFAULT_CONFIG, ...data, features: { ...DEFAULT_CONFIG.features, ...data?.features }, sefinekApi: data?.sefinekApi ?? DEFAULT_CONFIG.sefinekApi });

// The saved copy is used at once and refreshed in the background (changed keys apply on the next launch), so the map never waits for the network.
// With neither a copy nor an answer the built-in defaults are returned, marked isFallback so that the caller can try again later.
export const loadAppConfig = async () => {
	try {
		const cached = await readJson(CONFIG_FILE);
		if (!cached) return withDefaults(await fetchAndSave(CONFIG_PATH, CONFIG_FILE));

		fetchAndSave(CONFIG_PATH, CONFIG_FILE).catch(err => console.warn('App config not refreshed:', err.message));
		return withDefaults(cached);
	} catch (err) {
		console.warn('App config unavailable, using built-in defaults:', err.message);
		return { ...DEFAULT_CONFIG, isFallback: true };
	}
};

const loadWithCache = async (path, file) => {
	try {
		return await fetchAndSave(path, file);
	} catch (err) {
		const cached = await readJson(file);
		if (cached) return cached;

		throw err;
	}
};

let presetsPromise = null;

// Fetched once per session (the node sheet and the coverage tool both need them); a failure is not remembered, so the next call retries.
const loadRadioPresets = () => {
	presetsPromise ??= loadWithCache('/api/v1/radio-presets', PRESETS_FILE).then(normalizeRadioPresets).catch(err => {
		presetsPromise = null;
		throw err;
	});

	return presetsPromise;
};

// null while loading, an empty list when the presets cannot be had.
export const useRadioPresets = () => {
	const [presets, setPresets] = useState(null);

	useEffect(() => {
		let canceled = false;
		loadRadioPresets().then(list => !canceled && setPresets(list)).catch(err => {
			console.error('Failed to load radio presets:', err);
			if (!canceled) setPresets([]);
		});

		return () => {
			canceled = true;
		};
	}, []);

	return presets;
};

// Like on the website, the tools ask our own service only: the public ones limit batches and requests too tightly to be relied on.
export const getElevations = async (sefinekApi, points, { onProgress, signal } = {}) => {
	const providers = createElevationProviders({ getSefinekApi: () => sefinekApi, pack, unpack, fetchImpl: apiFetch });
	const elevations = await fetchElevationsChunked(providers, points, DEFAULT_ELEVATION_SOURCE, onProgress, signal);
	if (signal?.aborted) throw new Error('Elevation request canceled.');

	return elevations;
};
