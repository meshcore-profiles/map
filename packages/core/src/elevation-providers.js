import { runWithTimeout } from './abort.js';

const DEFAULT_CHUNK_SIZE = 100;
// Per request; a whole coverage batch fits well within it.
const REQUEST_TIMEOUT_MS = 60000;

// The elevation source of the terrain and coverage tools: our own backend, which takes a whole batch in one msgpack-encoded request, so maxBatchSize
// only bounds it via the server's own hard cap. The platform supplies getSefinekApi (backend address), pack/unpack (msgpackr) and optionally fetch.
export const createElevationProvider = ({ getSefinekApi, pack, unpack, fetchImpl = (...args) => fetch(...args) }) => ({
	label: 'Sefinek API, GEDTM30',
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
});

// The provider's fetch accepts an optional AbortSignal.
export const fetchElevations = (provider, points, signal) => runWithTimeout(requestSignal => provider.fetch(points, requestSignal), { timeoutMs: REQUEST_TIMEOUT_MS, signal });

export const fetchElevationsChunked = async (provider, points, onProgress, signal) => {
	const chunkSize = provider.maxBatchSize || DEFAULT_CHUNK_SIZE;
	const chunkCount = Math.ceil(points.length / chunkSize);
	const elevations = new Array(points.length);

	for (let c = 0; c < chunkCount; c++) {
		const start = c * chunkSize;
		const end = Math.min(start + chunkSize, points.length);
		if (signal?.aborted) throw new Error('Elevation request canceled.');

		onProgress?.(c + 1, chunkCount);
		const chunk = await fetchElevations(provider, points.slice(start, end), signal);
		for (let k = 0; k < chunk.length; k++) elevations[start + k] = chunk[k];
	}

	return elevations;
};
