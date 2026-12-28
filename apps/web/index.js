import '../../loadEnv.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import { parseAppVersion } from '@meshcore-map/core/version';
import { BANDWIDTHS, COVERAGE_DEFAULTS, RESOLUTION_LABEL_KEYS } from '@meshcore-map/core/coverage';
import { DEFAULT_ANTENNA_HEIGHTS } from '@meshcore-map/core/los';
import { PLACE_SEARCH_ORIGIN } from '@meshcore-map/core/places';
import { sitePrivacyUrl, termsUrl } from '@meshcore-map/core/sites';

// Site configuration
import features from './config/features.js';
import { PROFILES_ORIGIN, FLASHER_ORIGIN } from './config/profiles.js';
import * as SITES from './config/sites.js';

const { version } = pkg;
const { DOMAIN, NODE_ENV, PORT, SITE_MODE } = process.env;
const release = parseAppVersion(version);
const isProd = NODE_ENV === 'production';
const siteMode = (SITE_MODE || 'auto').toLowerCase();

const resolveSite = req => {
	if (siteMode === 'poland') return SITES.poland;
	if (siteMode === 'global') return SITES.global;
	return SITES.HOSTS[req.hostname] || SITES.default;
};

// CORS and content security policy
const CDN_ORIGIN = 'https://cdn.sefinek.net';
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const SAFE_ORIGINS = [
	'https://flasher.meshcorepolska.org',
	...(isProd ? [] : ['http://127.0.0.1:4101', 'http://localhost:4101']),
];

const TILE_HOSTS = [
	'https://tile.openstreetmap.org',
	'https://*.tile.opentopomap.org',
	'https://*.tile-cyclosm.openstreetmap.fr',
	'https://*.tile.openstreetmap.fr',
	'https://ibasemaps-api.arcgis.com',
	'https://basemapstyles-api.arcgis.com',
	'https://basemaps-api.arcgis.com',
	'https://cdn.arcgis.com',
	'https://*.basemaps.cartocdn.com',
	'https://api.maptiler.com',
	'https://tiles.openfreemap.org',
	'https://tiles.versatiles.org',
	'https://opentopomap.org',
	'https://tiles.mapterhorn.com',
];

// Database and Redis
import MongooseConnection from '../../global/database/mongoose.js';
import RedisClient from '../../global/services/redis.js';

// Middleware imports
import timeout from './middleware/timeout.js';
import logger from '../../global/middleware/morgan.js';
import * as limiter from './middleware/ratelimit.js';
import language from './middleware/language.js';
import languageNegotiation from './middleware/languageNegotiation.js';
import { detectLanguagePrefix, isLanguageAgnosticPath } from '../../global/utils/languageResolver.js';
import { SUPPORTED } from '../../global/services/i18n.js';
import noindex from '../../global/middleware/noindex.js';
import AppLinksRouter from './routes/AppLinks.js';

import HttpError from './utils/httpError.js';
import modules, { CORE_DIR } from './utils/modules.js';
import buildSeo from './utils/seo.js';

// Create an Express app
const app = express();

// Configure the app
if (isProd) app.set('trust proxy', 1);
app.set('views', path.join(import.meta.dirname, 'views'));
app.set('view engine', 'ejs');

app.locals.domain = `${DOMAIN}${isProd ? '' : `:${PORT}`}`;
app.locals.v = release.version;
app.locals.releaseDate = release.date;
app.locals.features = features;
app.locals.toolForms = { BANDWIDTHS, COVERAGE_DEFAULTS, RESOLUTION_LABEL_KEYS, DEFAULT_ANTENNA_HEIGHTS };
app.locals.policies = { sitePrivacyUrl, termsUrl };
app.locals.buildSeo = buildSeo;
app.locals.modules = modules;

// Use middlewares
// Helmet reads the nonce from res.locals when it builds the CSP header.
app.use((req, res, next) => {
	res.locals.cspNonce = crypto.randomBytes(16).toString('base64');
	next();
});

app.use(helmet({
	crossOriginResourcePolicy: false,
	referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
	contentSecurityPolicy: {
		useDefaults: false,
		directives: {
			defaultSrc: ['\'self\''],
			baseUri: ['\'self\''],
			objectSrc: ['\'none\''],
			scriptSrc: ['\'self\'', CDN_ORIGIN, TURNSTILE_ORIGIN, (req, res) => `'nonce-${res.locals.cspNonce}'`],
			scriptSrcAttr: ['\'none\''],
			styleSrc: ['\'self\'', 'https://fonts.googleapis.com', (req, res) => `'nonce-${res.locals.cspNonce}'`],
			fontSrc: ['\'self\'', 'https://fonts.gstatic.com'],
			imgSrc: ['\'self\'', 'data:', 'blob:', CDN_ORIGIN, 'https://meshcorepolska.org', PROFILES_ORIGIN, FLASHER_ORIGIN, ...TILE_HOSTS],
			connectSrc: ['\'self\'', TURNSTILE_ORIGIN, 'https://meshcorepolska.org', ...(process.env.SEFINEK_API ? [process.env.SEFINEK_API] : []), PLACE_SEARCH_ORIGIN, ...TILE_HOSTS],
			workerSrc: ['\'self\'', 'blob:'],
			childSrc: ['\'self\'', 'blob:'],
			frameSrc: ['\'self\'', 'blob:', TURNSTILE_ORIGIN],
			manifestSrc: ['\'self\''],
			frameAncestors: ['\'self\''],
			formAction: ['\'self\''],
		},
	},
}));
app.use(cors({ origin: SAFE_ORIGINS }));

// Static files and app links
app.use(express.static(path.join(import.meta.dirname, 'public')));
app.use('/core', express.static(CORE_DIR));
app.use(AppLinksRouter);

// Resolve the site and language prefix before language negotiation.
app.use((req, res, next) => {
	req.site = resolveSite(req);
	next();
});

app.use((req, res, next) => {
	if (isLanguageAgnosticPath(req.path)) return next();

	const detected = detectLanguagePrefix(req.url, req.site.defaultLanguage);
	if (detected) {
		req.forcedLanguage = detected.language;
		req.url = detected.url;
	}
	next();
});

// The embedding site can override the map language with ?lang=.
app.use((req, res, next) => {
	if (req.path === '/embed' && SUPPORTED.includes(req.query.lang)) req.forcedLanguage = req.query.lang;
	next();
});

app.use(languageNegotiation);
app.use(language);

// Request logging and limits
app.use(logger);
app.use('/api', noindex);
if (isProd) app.use(limiter.global);
app.use(timeout());


// Routes
import IndexRouter from './routes/Index.js';
import APIRouter from './routes/Api.js';
import NodeDeletionRouter from './routes/NodeDeletion.js';
import EmbedRouter from './routes/Embed.js';

app.use(IndexRouter);
app.use(EmbedRouter);
app.use('/api/v1', APIRouter);
app.use('/api/v1', NodeDeletionRouter);


// Error handling
app.use((req, res) => HttpError(res, 404));
app.use((err, req, res, _next) => HttpError(res, err.status >= 400 && err.status < 600 ? err.status : 500, err));

// Start the server
const server = app.listen(PORT, () => process.send ? process.send('ready') : console.log(`Server running at ${DOMAIN}:${PORT}`));

// Graceful shutdown
// PM2 sends SIGINT on restart. Keep database connections open until pending requests finish.
let shuttingDown = false;
const shutdown = signal => {
	if (shuttingDown) return;
	shuttingDown = true;
	console.log(`${signal} received, shutting down...`);

	setTimeout(() => process.exit(1), 5000).unref();

	server.close(async () => {
		await Promise.allSettled([MongooseConnection.close(), RedisClient.quit()]);
		process.exit(0);
	});
	server.closeIdleConnections();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
