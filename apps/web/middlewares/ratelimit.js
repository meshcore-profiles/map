import createRateLimit from '../../../global/middlewares/rateLimit.js';
import HttpError from '../utils/httpError.js';
import { fail } from '../utils/api.js';

export const global = createRateLimit({ windowMs: 40 * 1000, limit: 24, prefix: 'mcprof-map:ratelimit:global:', handler: (req, res) => HttpError(res, 429) });

const deletionLimitHandler = (req, res) => fail(res, 429, req.t('deletion:errors.rateLimited'));
const apiLimitHandler = (req, res) => fail(res, 429, req.t('error:http.429.message'));

export const nodeDeletionAttempts = createRateLimit({
	windowMs: 10 * 60 * 1000,
	limit: 10,
	requestPropertyName: 'nodeDeletionAttemptsLimit',
	prefix: 'mcprof-map:ratelimit:deletion:attempts:',
	handler: deletionLimitHandler,
});

export const nodeDeletion = createRateLimit({
	windowMs: 24 * 60 * 60 * 1000,
	limit: 3,
	skipFailedRequests: true,
	requestPropertyName: 'nodeDeletionDailyLimit',
	prefix: 'mcprof-map:ratelimit:deletion:daily:',
	handler: deletionLimitHandler,
});

export const testerSignup = createRateLimit({
	windowMs: 60 * 60 * 1000,
	limit: 5,
	requestPropertyName: 'testerSignupLimit',
	prefix: 'mcprof-map:ratelimit:testers:',
	handler: (req, res) => fail(res, 429, req.t('map:testers.errors.rateLimited')),
});

export const nodeProfile = createRateLimit({ windowMs: 60 * 1000, limit: 60, prefix: 'mcprof-map:ratelimit:node-profile:', handler: apiLimitHandler });

export const statsHistory = createRateLimit({ windowMs: 60 * 1000, limit: 30, prefix: 'mcprof-map:ratelimit:stats-history:', handler: apiLimitHandler });
