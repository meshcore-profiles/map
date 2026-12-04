// Request handlers of the node endpoints. The data sources are passed in, so the handlers work without Redis.

const PUBLIC_KEY_PATTERN = /^[0-9a-f]{64}$/;
const ENCODINGS = ['br', 'gzip'];
// The cached nodes are refreshed every 10 minutes; this much silence means several refreshes in a row did not happen.
export const MAX_DATA_AGE_MS = 35 * 60 * 1000;

const getRegion = req => req.query.region === 'all' ? 'all' : 'pl';

const fail = (res, status, message) => res.status(status).json({ success: false, status, message });

// slim: without the contact links. version keeps the tags of the two sets apart.
export const createNodesHandler = ({ getLastRefreshedAt, getBundle, slim }) => {
	const version = slim ? 'v2' : 'v1';

	return async (req, res) => {
		const region = getRegion(req);
		// Read before the data: the data is then at least as new as its tag.
		const lastRefreshedAt = await getLastRefreshedAt();

		// Kept by the browser, but asked about every time; an unchanged set is answered without being read.
		res.set('Cache-Control', 'no-cache');
		res.vary('Accept-Encoding');
		if (lastRefreshedAt) {
			// Weak: the same data is sent in different encodings.
			res.set('ETag', `W/"nodes-${version}-${region}-${lastRefreshedAt.getTime()}"`);
			res.set('X-Data-Updated', lastRefreshedAt.toISOString());
			if (req.fresh) return res.status(304).end();
		}

		const bundle = await getBundle(region, lastRefreshedAt?.getTime() ?? null, { slim });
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
};

// The contact link of one node, which the slim set leaves out.
export const createNodeLinkHandler = ({ getLastRefreshedAt, getBundle }) => async (req, res) => {
	const publicKey = req.params.publicKey.toLowerCase();
	if (!PUBLIC_KEY_PATTERN.test(publicKey)) return fail(res, 400, req.t('error:badRequest'));

	const lastRefreshedAt = await getLastRefreshedAt();
	const bundle = await getBundle('all', lastRefreshedAt?.getTime() ?? null, { slim: true });
	if (!bundle) return fail(res, 503, req.t('error:nodesNotAvailable'));

	const link = bundle.links.get(publicKey);
	if (!link) return fail(res, 404, req.t('error:notFound'));

	res.set('Cache-Control', 'public, max-age=300');
	res.json({ success: true, status: 200, message: 'OK', data: { link: link.toString('hex') } });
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
