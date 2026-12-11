import express from 'express';
import emailValidator from '@sefinek/email-validator';
import verifyMx from '@sefinek/email-validator/mx';
import * as limiter from '../middlewares/ratelimit.js';
import verifyTurnstile from '../services/turnstile.js';
import { fail } from '../utils/api.js';
import { TESTER_SIGNUP_ORIGINS } from '../config/testerSignup.js';
import FlasherTesterSignup from '../../../global/database/models/flasherTesterSignup.model.js';

const router = express.Router();
const tcpClient = process.env.TCPDATA_HOST && process.env.TCPDATA_PORT
	? await import('../../../global/services/tcpClient.js')
	: null;
// failOpen: a DNS hiccup must not turn away a real address; only a domain that answers without mail servers is refused.
const MX_OPTIONS = { validateSyntax: false, timeout: 2500, tries: 2, failOpen: true };

// The form of another allowed site gets its Turnstile token for that site's hostname.
const formHostname = req => TESTER_SIGNUP_ORIGINS.includes(req.get('Origin')) ? new URL(req.get('Origin')).hostname : req.hostname;

router.use('/tester-signup', (req, res, next) => {
	res.set('Cache-Control', 'no-store');
	next();
});

// Signups for the closed alpha of the MeshCore Flasher app, from this map and the forms of TESTER_SIGNUP_ORIGINS.
router.post('/tester-signup', limiter.testerSignup, express.json({ limit: '4kb' }), async (req, res) => {
	if (!req.site.testerSignup || !process.env.TESTERS_TURNSTILE_SITEKEY || !process.env.TESTERS_TURNSTILE_SECRET || !tcpClient) {
		return fail(res, 503, req.t('map:testers.errors.unavailable'));
	}

	const { email, consent, token } = req.body || {};
	const normalized = typeof email === 'string' ? email.trim().toLowerCase() : '';
	if (consent !== true || normalized.length > 254 || !emailValidator(normalized)) {
		return fail(res, 400, req.t('map:testers.errors.invalidRequest'));
	}

	if (!(await verifyTurnstile(token, req.ip, formHostname(req), { secret: process.env.TESTERS_TURNSTILE_SECRET, action: 'tester-signup' }))) {
		return fail(res, 400, req.t('map:testers.errors.captcha'));
	}

	const [emailCheck, acceptsMail] = await Promise.all([tcpClient.checkEmail(normalized), verifyMx(normalized, MX_OPTIONS)]);
	if (emailCheck?.success !== true) {
		return fail(res, 503, req.t('map:testers.errors.unavailable'));
	}

	if (emailCheck.blacklisted) {
		const message = emailCheck.reason === 'domain'
			? req.t('map:testers.errors.disposableEmail')
			: req.t('map:testers.errors.blockedEmail');
		return fail(res, 400, message);
	}

	if (!acceptsMail) {
		return fail(res, 400, req.t('map:testers.errors.invalidDomain'));
	}

	// The language of the page decides the language of the invitation; a second signup changes nothing.
	await FlasherTesterSignup.updateOne(
		{ email: normalized },
		{ $setOnInsert: { email: normalized, language: req.language === 'en' ? 'en' : 'pl', consentAt: new Date() } },
		{ upsert: true }
	);

	res.json({ success: true, status: 200, message: 'OK' });
});

router.use('/tester-signup', (err, req, res, _next) => {
	const status = [400, 413].includes(err.status) ? err.status : 500;
	if (status === 500) console.error(err);

	fail(res, status, req.t(status === 500 ? 'error:internalServerError' : 'map:testers.errors.invalidRequest'));
});

export default router;
