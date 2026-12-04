import { API_BASE } from '../config';
import { apiFetch, withTimeout } from './http';

const TIMEOUT_MS = 10000;

// A style document or TileJSON of a basemap provider. The keys are restricted to the site's origin, hence the Referer.
// A failure carries the HTTP status, 0 when the request got no answer (offline, timeout). noStore: the answer may not stay in the HTTP cache either.
export const fetchMapDocument = async (url, { noStore = false } = {}) => {
	try {
		return await withTimeout(async signal => {
			const res = await apiFetch(url, { signal, headers: { Referer: `${API_BASE}/`, ...(noStore && { 'Cache-Control': 'no-store' }) } });
			if (!res.ok) throw Object.assign(new Error(`Map request returned ${res.status}`), { status: res.status });

			const body = await res.json();
			// Esri answers an invalid or exhausted token with an error object (its code is the HTTP-like status), not always with an error status.
			if (body?.error?.code) throw Object.assign(new Error(`Map request returned ${body.error.code}`), { status: Number(body.error.code) });

			return body;
		}, TIMEOUT_MS);
	} catch (err) {
		throw err.status ? err : Object.assign(err, { status: 0 });
	}
};
