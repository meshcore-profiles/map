import { t } from './i18n.js';
import { initModal } from './modal.js';
import { readStored, writeStored } from './storage.js';
import { showToast } from './toast.js';
import { loadTurnstile } from './turnstile.js';

const DISMISSED_KEY = 'flasherTesterBannerDismissedAt';
const SIGNED_UP_KEY = 'flasherTesterSignedUp';
const DISMISS_FOR_MS = 7 * 24 * 60 * 60 * 1000;

// Signup for the closed alpha of the MeshCore Flasher app: a dismissible banner that opens a dialog with an email form.
export const initTesterSignup = () => {
	const el = name => document.getElementById(`tester-${name}`);
	const banner = el('banner');
	const form = el('form');
	if (!banner || !form || !window.MAP_CONFIG.testerSignupUrl) return;

	const overlay = el('overlay');
	const email = el('email');
	const consent = el('consent');
	const captcha = el('captcha');
	const status = el('status');
	const submit = el('submit');
	const done = el('done');
	let widgetId;
	let request;
	let generation = 0;

	const setStatus = message => {
		status.textContent = message;
		status.hidden = !message;
	};

	const clearChallenge = () => {
		generation++;
		request?.abort();
		request = null;
		if (widgetId != null) window.turnstile?.remove(widgetId);
		widgetId = null;
		captcha.replaceChildren();
		captcha.hidden = true;
	};

	const modal = initModal(null, 'tester-overlay', {
		onDismiss: () => {
			clearChallenge();
			submit.disabled = false;
			setStatus('');
			if (banner.isConnected) {
				banner.hidden = false;
				el('join').focus();
			}
		},
	});

	const showError = (key, message, kind = 'error') => {
		clearChallenge();
		submit.disabled = false;
		setStatus('');
		showToast(message || t(`map:testers.errors.${key}`), { status: kind });
	};

	const send = async (token, attempt) => {
		if (attempt !== generation || request) return;
		request = new AbortController();
		setStatus(t('map:testers.sending'));
		try {
			const response = await fetch(window.MAP_CONFIG.testerSignupUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				body: JSON.stringify({ email: email.value.trim(), consent: true, token }),
				signal: request.signal,
			});
			const data = await response.json();
			if (attempt !== generation) return;
			if (!response.ok || !data.success) {
				showError('request', typeof data.message === 'string' ? data.message : null, response.status >= 500 ? 'error' : 'warning');
				return;
			}

			writeStored(SIGNED_UP_KEY, '1');
			banner.remove();
			clearChallenge();
			el('fields').hidden = true;
			submit.hidden = true;
			setStatus(t('map:testers.success'));
			done.hidden = false;
			done.focus();
		} catch (err) {
			if (attempt === generation && err.name !== 'AbortError') showError('request');
		} finally {
			if (attempt === generation) request = null;
		}
	};

	const startChallenge = async () => {
		clearChallenge();
		const attempt = generation;
		submit.disabled = true;
		if (!window.MAP_CONFIG.testerTurnstileSitekey) {
			showError('unavailable');
			return;
		}

		captcha.hidden = false;
		try {
			await loadTurnstile();
			if (attempt !== generation) return;
			widgetId = window.turnstile.render(captcha, {
				sitekey: window.MAP_CONFIG.testerTurnstileSitekey,
				action: 'tester-signup',
				language: window.MAP_CONFIG.languageCode,
				theme: 'dark',
				size: captcha.clientWidth < 300 ? 'compact' : 'normal',
				callback: token => void send(token, attempt),
				'error-callback': () => { if (attempt === generation) showError('captcha', null, 'warning'); },
				'expired-callback': () => { if (attempt === generation) showError('expired', null, 'warning'); },
				'timeout-callback': () => { if (attempt === generation) showError('expired', null, 'warning'); },
			});
		} catch {
			if (attempt === generation) showError('load');
		}
	};

	form.addEventListener('submit', event => {
		event.preventDefault();
		if (submit.disabled) return;
		const emailOk = email.value.trim() && email.checkValidity();
		if (!emailOk || !consent.checked) {
			showToast(t('map:testers.errors.invalidRequest'), { status: 'warning' });
			(emailOk ? consent : email).focus();
			return;
		}
		void startChallenge();
	});

	el('close').addEventListener('click', modal.dismiss);
	done.addEventListener('click', modal.dismiss);

	overlay.addEventListener('keydown', event => {
		if (event.key !== 'Tab') return;
		const focusable = [...overlay.querySelectorAll('button, input, a[href], iframe')].filter(element => !element.hidden && !element.disabled && !element.closest('[hidden]'));
		const first = focusable[0];
		const last = focusable.at(-1);
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	});

	// One banner at a time: the offer to open a shared link in the app goes first.
	if (document.getElementById('app-banner')) return;
	if (readStored(SIGNED_UP_KEY) || Date.now() - Number(readStored(DISMISSED_KEY)) < DISMISS_FOR_MS) return;

	el('join').addEventListener('click', () => {
		banner.hidden = true;
		modal.open();
		email.focus();
	});
	banner.querySelector('.app-banner-dismiss').addEventListener('click', () => {
		writeStored(DISMISSED_KEY, String(Date.now()));
		banner.remove();
	});
	banner.hidden = false;
};
