import { Router } from 'express';
import { getLastRefreshedAt, getStats, formatWarsawDate } from '../../../global/services/nodeCache.js';
import getRadioPresets from '../services/radioPresets.js';
import getNodeBundle from '../services/nodeBundle.js';
import { createHealthHandler, createNodesHandler } from '../utils/nodeHandlers.js';
import { fail, getRegion } from '../utils/api.js';
import features from '../config/features.js';
import { PROFILES_URL } from '../config/profiles.js';
import getNodeProfile, { getProfileKeys } from '../services/nodeProfile.js';
import { nodeProfile as nodeProfileLimiter, statsHistory as statsHistoryLimiter } from '../middlewares/ratelimit.js';
import StatsDaily from '../../../global/database/models/statsDaily.model.js';

const router = Router();
const nodeSources = { getLastRefreshedAt, getBundle: getNodeBundle };

const MAX_HISTORY_DAYS = 365;
const DEFAULT_HISTORY_DAYS = 90;
const MAX_HISTORY_ROWS = 5000;

const DAYS_PATTERN = /^[1-9]\d{0,2}$/;

// For endpoints read by other sites. Set first, so their errors (rate limit included) are readable there too.
const allowAnyOrigin = (req, res, next) => {
	res.set('Access-Control-Allow-Origin', '*');
	next();
};

// The number of days of history a request asks for: null for the whole history, undefined when the value is not valid.
const getHistoryDays = ({ days }) => {
	if (days === undefined) return DEFAULT_HISTORY_DAYS;
	if (days === 'all') return null;
	if (typeof days !== 'string' || !DAYS_PATTERN.test(days)) return undefined;

	const value = Number(days);
	return value <= MAX_HISTORY_DAYS ? value : undefined;
};

router.get('/nodes', createNodesHandler(nodeSources));

router.get('/health', createHealthHandler({ getLastRefreshedAt }));

// Basemap keys for the mobile app: its own keys (*_MOBILE, created for the app without the website's referrer restriction), never the site's.
const getBasemapConfig = () => ({
	esriApiKey: process.env.ESRI_API_KEY_MOBILE || null,
	cartoApiKey: process.env.CARTO_API_KEY_MOBILE || null,
	maptilerApiKey: process.env.MAPTILER_API_KEY_MOBILE || null,
});

// Config for the mobile client (the same data the site gets in window.MAP_CONFIG).
router.get('/app-config', (req, res) => {
	res.set('Cache-Control', 'public, max-age=300');
	res.json({ success: true, status: 200, message: 'OK', data: { features, sefinekApi: process.env.SEFINEK_API || null, bugsnagApiKey: process.env.BUGSNAG_API_KEY || null, basemaps: getBasemapConfig() } });
});

router.get('/node-profile-keys', nodeProfileLimiter, async (req, res) => {
	res.set('Cache-Control', 'public, max-age=300');
	res.json({ success: true, status: 200, message: 'OK', data: [...await getProfileKeys()] });
});

router.get('/node-profile/:publicKey', nodeProfileLimiter, async (req, res) => {
	const profile = await getNodeProfile(req.params.publicKey);
	if (profile === undefined) return fail(res, 400, req.t('error:badRequest'));

	res.set('Cache-Control', 'public, max-age=60');
	if (!profile) return fail(res, 404, req.t('error:notFound'));

	res.json({ success: true, status: 200, message: 'OK', data: { ...profile, profileUrl: PROFILES_URL } });
});

router.get('/radio-presets', async (req, res) => {
	const presets = await getRadioPresets();
	if (!presets.length) return fail(res, 503, req.t('error:radioPresetsNotAvailable'));

	res.set('Cache-Control', 'public, max-age=300');
	res.json({ success: true, status: 200, message: 'OK', data: presets });
});

router.get('/repeater-stats', allowAnyOrigin, async (req, res) => {
	const region = getRegion(req);
	if (!region) return fail(res, 400, req.t('error:badRequest'));

	const stats = await getStats(region);
	if (!stats) return fail(res, 503, req.t('error:nodesNotAvailable'));

	res.set('Cache-Control', 'public, max-age=60');
	res.json({ success: true, status: 200, message: 'OK', data: stats });
});

router.get('/stats/history', allowAnyOrigin, statsHistoryLimiter, async (req, res) => {
	const region = getRegion(req);
	const days = getHistoryDays(req.query);
	if (!region || days === undefined) return fail(res, 400, req.t('error:badRequest'));

	const query = { region };
	if (days !== null) query.date = { $gte: formatWarsawDate(new Date(Date.now() - days * 24 * 60 * 60 * 1000)) };

	const history = await StatsDaily.find(query, '-_id -region')
		.sort({ date: 1 })
		.limit(MAX_HISTORY_ROWS)
		.lean();

	res.set('Cache-Control', 'public, max-age=300');
	res.json({ success: true, status: 200, message: 'OK', data: history });
});

// Express passes the failures of async handlers here.
const handleError = (err, req, res, _next) => {
	console.error(err);
	if (res.headersSent) return res.end();

	res.set('Cache-Control', 'no-store');
	fail(res, 500, req.t('error:internalServerError'));
};

router.use(handleError);

export default router;
