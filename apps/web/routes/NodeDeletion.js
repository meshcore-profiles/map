import express from 'express';
import * as limiter from '../middlewares/ratelimit.js';
import verifyTurnstile from '../services/turnstile.js';
import { buildDeletionMailUrl } from '@meshcore-map/core/deletion';
import { fail } from '../utils/api.js';

const router = express.Router();

router.use('/node-deletion', (req, res, next) => {
	res.set('Cache-Control', 'no-store');
	next();
});

router.post('/node-deletion', limiter.nodeDeletionAttempts, limiter.nodeDeletion, express.json({ limit: '4kb' }), async (req, res) => {
	if (!process.env.TURNSTILE_SITEKEY || !process.env.TURNSTILE_SECRET) {
		return fail(res, 503, req.t('deletion:errors.unavailable'));
	}

	const { publicKey, ownerConfirmed, token } = req.body || {};
	if (ownerConfirmed !== true || typeof publicKey !== 'string' || !(/^[a-f0-9]{64}$/i).test(publicKey)) {
		return fail(res, 400, req.t('deletion:errors.invalidRequest'));
	}

	if (!(await verifyTurnstile(token, req.ip, req.hostname, { secret: process.env.TURNSTILE_SECRET, action: 'node-deletion', cdata: publicKey }))) {
		return fail(res, 400, req.t('deletion:errors.captcha'));
	}

	res.json({ success: true, status: 200, message: 'OK', data: { mailto: buildDeletionMailUrl(publicKey, req.t, req.site.domain) } });
});

router.use('/node-deletion', (err, req, res, _next) => {
	const status = [400, 413].includes(err.status) ? err.status : 500;
	if (status === 500) console.error(err);

	fail(res, status, req.t(status === 500 ? 'error:internalServerError' : 'deletion:errors.invalidRequest'));
});

export default router;
