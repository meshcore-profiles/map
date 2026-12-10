import { fail, getRegion } from './api.js';

// Request handlers of the node endpoints. The data sources are passed in, so the handlers work without Redis.

const ENCODINGS = ['br', 'gzip'];
// The cached nodes are refreshed every 10 minutes; this much silence means several refreshes in a row did not happen.
export const MAX_DATA_AGE_MS = 35 * 60 * 1000;

export const createNodesHandler = ({ getLastRefreshedAt, getBundle }) => async (req, res) => {
	const region = getRegion(req);
	if (!region) return fail(res, 400, req.t('error:badRequest'));

	// Read before the data: the data is then at least as new as its tag.
	const lastRefreshedAt = await getLastRefreshedAt();

	// Kept by the browser, but asked about every time; an unchanged set is answered without being read.
	res.set('Cache-Control', 'no-cache');
	res.vary('Accept-Encoding');
	if (lastRefreshedAt) {
		// Weak: the same data is sent in different encodings.
		res.set('ETag', `W/"nodes-${region}-${lastRefreshedAt.getTime()}"`);
		res.set('X-Data-Updated', lastRefreshedAt.toISOString());
		if (req.fresh) return res.status(304).end();
	}

	const bundle = await getBundle(region, lastRefreshedAt?.getTime() ?? null);
	if (!bundle) {
		res.removeHeader('ETag');
		res.set('Cache-Control', 'no-store');
		return fail(res, 503, req.t('error:nodesNotAvailable'));
	}

	const encoding = ENCODINGS.find(name => req.acceptsEncodings(name));
	if (encoding) res.set('Content-Encoding', encoding);

	res.set('Content-Type', 'application/octet-stream');
	// The size after decoding, which download progress is measured against: Content-Length counts the compressed bytes, or is dropped on the way.
	res.set('X-Data-Length', String(bundle.data.length));
	res.send(encoding ? bundle.encoded[encoding] : bundle.data);
};

// For uptime monitors: 503 once the cached nodes stop being refreshed.
export const createHealthHandler = ({ getLastRefreshedAt, now = Date.now }) => async (req, res) => {
	const lastRefreshedAt = await getLastRefreshedAt();
	const age = lastRefreshedAt ? now() - lastRefreshedAt.getTime() : null;
	const healthy = age !== null && age <= MAX_DATA_AGE_MS;
	const status = healthy ? 200 : 503;

	res.set('Cache-Control', 'no-store');
	res.status(status).json({
		success: healthy,
		status,
		message: healthy ? 'OK' : req.t('error:nodesNotAvailable'),
		data: { lastRefreshedAt: lastRefreshedAt?.toISOString() ?? null, ageSeconds: age === null ? null : Math.round(age / 1000) },
	});
};
