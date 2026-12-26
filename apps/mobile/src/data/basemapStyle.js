import { createRequestPauses } from '@meshcore-map/core/request-pauses';
import { apiFetch, withTimeout } from './http';
import { refererHeaders } from './mapRequests';

const TIMEOUT_MS = 10000;
const pauses = createRequestPauses();

// A failure carries the HTTP status, 0 when the request got no answer (offline, timeout). noStore: the answer may not stay in the HTTP cache either.
export const fetchMapDocument = async (url, { noStore = false } = {}) => {
	if (pauses.isPaused(url)) throw Object.assign(new Error('Map request held back after a 429'), { status: 429 });

	try {
		return await withTimeout(async signal => {
			const res = await apiFetch(url, { signal, headers: { ...refererHeaders(url), ...(noStore && { 'Cache-Control': 'no-store' }) } });
			if (res.status === 429) pauses.pause(url, res.headers.get('Retry-After'));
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
