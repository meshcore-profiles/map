import { API_BASE } from '../config';
import { apiFetch, withTimeout } from './http';

const TIMEOUT_MS = 10000;

// A style document or TileJSON of a basemap provider. The keys are restricted to the site's origin, hence the Referer.
// A failure carries the HTTP status, 0 when the request got no answer (offline, timeout).
export const fetchMapDocument = async url => {
	try {
		return await withTimeout(async signal => {
			const res = await apiFetch(url, { signal, headers: { Referer: `${API_BASE}/` } });
			if (!res.ok) throw Object.assign(new Error(`Map request returned ${res.status}`), { status: res.status });

			return res.json();
		}, TIMEOUT_MS);
	} catch (err) {
		throw err.status ? err : Object.assign(err, { status: 0 });
	}
};
