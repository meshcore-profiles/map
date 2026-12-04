import { runWithTimeout } from './abort.js';

const DEFAULT_CHUNK_SIZE = 100;
// Per request; a whole coverage batch of our own backend fits well within it.
const REQUEST_TIMEOUT_MS = 60000;

export const DEFAULT_ELEVATION_SOURCE = 'sefinek';
// The sources a user can choose from, in the order they are listed.
export const ELEVATION_SOURCES = [
	{ id: DEFAULT_ELEVATION_SOURCE, labelKey: 'settings:elevationSefinek', descriptionKey: 'settings:elevationSefinekDesc' },
	{ id: 'open-elevation', labelKey: 'settings:elevationOpenElevation', descriptionKey: 'settings:elevationOpenElevationDesc' },
	{ id: 'open-meteo', labelKey: 'settings:elevationOpenMeteo', descriptionKey: 'settings:elevationOpenMeteoDesc' },
];
export const normalizeElevationSource = value => ELEVATION_SOURCES.some(source => source.id === value) ? value : DEFAULT_ELEVATION_SOURCE;

const assertElevations = (provider, elevations, points) => {
	if (!Array.isArray(elevations) || elevations.length !== points.length || !elevations.every(Number.isFinite)) throw new Error(`${provider} returned incomplete elevation data.`);

	return elevations;
};

const fetchFromLookupApi = (fetchImpl, url, points, signal) => fetchImpl(url, {
	method: 'POST',
	signal,
	headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
	body: JSON.stringify({ locations: points.map(p => ({ latitude: p.lat, longitude: p.lng })) }),
});

// The platform supplies getSefinekApi (backend address), pack/unpack (msgpackr) and optionally fetch.
// Every provider's fetch accepts an optional AbortSignal.
// Our own backend (unlike the third-party providers below) accepts a single msgpack-encoded
// request for the whole batch, so maxBatchSize only bounds it via the server's own hard cap.
export const createElevationProviders = ({ getSefinekApi, pack, unpack, fetchImpl = (...args) => fetch(...args) }) => ({
	sefinek: {
		label: 'Sefinek API',
		maxBatchSize: 20000, // matches the server's MAX_LOCATIONS_MSGPACK - always fits a whole coverage batch in one request
		fetch: async (points, signal) => {
			const base = getSefinekApi();
			if (!base) throw new Error('Sefinek API address is not configured.');

			const body = pack({ locations: points.map(p => ({ latitude: p.lat, longitude: p.lng })) });
			const res = await fetchImpl(`${base}/api/v2/elevation`, {
				method: 'POST',
				headers: { 'Accept': 'application/msgpack', 'Content-Type': 'application/msgpack' },
				body,
				signal,
			});
			if (!res.ok) throw new Error(`Sefinek API returned error ${res.status}`);

			const data = unpack(new Uint8Array(await res.arrayBuffer()));
			const elevations = data.results.map(r => r.elevation);
			// The API answers 200 with null for points it could not resolve; treating them as 0 would fake a flat terrain.
			if (elevations.length !== points.length || !elevations.every(Number.isFinite)) throw new Error('Sefinek API returned incomplete elevation data.');

			return elevations;
		},
	},
	'open-elevation': {
		label: 'Open-Elevation',
		maxBatchSize: 100,
		fetch: async (points, signal) => {
			const res = await fetchFromLookupApi(fetchImpl, 'https://api.open-elevation.com/api/v1/lookup', points, signal);
			if (!res.ok) throw new Error(`Open-Elevation returned error ${res.status}`);

			const data = await res.json();
			return assertElevations('Open-Elevation', data.results?.map(r => r.elevation), points);
		},
	},
	'open-meteo': {
		label: 'Open-Meteo',
		maxBatchSize: 100,
		fetch: async (points, signal) => {
			const lat = points.map(p => p.lat).join(',');
			const lng = points.map(p => p.lng).join(',');
			const res = await fetchImpl(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`, { signal });
			if (!res.ok) throw new Error(`Open-Meteo returned error ${res.status}`);

			const data = await res.json();
			return assertElevations('Open-Meteo', data.elevation, points);
		},
	},
});

export const fetchElevations = (providers, points, source, signal) => {
	const provider = providers[source] || providers[DEFAULT_ELEVATION_SOURCE];

	return runWithTimeout(requestSignal => provider.fetch(points, requestSignal), { timeoutMs: REQUEST_TIMEOUT_MS, signal });
};

export const fetchElevationsChunked = async (providers, points, source, onProgress, signal) => {
	const provider = providers[source] || providers[DEFAULT_ELEVATION_SOURCE];
	const chunkSize = provider.maxBatchSize || DEFAULT_CHUNK_SIZE;
	const chunkCount = Math.ceil(points.length / chunkSize);
	const elevations = new Array(points.length);

	for (let c = 0; c < chunkCount; c++) {
		const start = c * chunkSize;
		const end = Math.min(start + chunkSize, points.length);
		if (signal?.aborted) throw new Error('Elevation request canceled.');

		onProgress?.(c + 1, chunkCount);
		const chunk = await runWithTimeout(requestSignal => provider.fetch(points.slice(start, end), requestSignal), { timeoutMs: REQUEST_TIMEOUT_MS, signal });
		for (let k = 0; k < chunk.length; k++) elevations[start + k] = chunk[k];
	}

	return elevations;
};
