import { buildAndroidIntentUrl, isAndroid, isMapLink } from '/core/app-link.js';
import { GITHUB_URL } from '/core/sites.js';
import { t } from './i18n.js';
import { readStored, writeStored } from './storage.js';

const MCMAP_DISMISSED_KEY = 'appBannerDismissedAt';
const MCMAP_DISMISS_FOR_MS = 14 * 24 * 60 * 60 * 1000;

const PLAY_DISMISSED_KEY = 'playBannerDismissedAt';
const PLAY_DISMISS_FOR_MS = 30 * 24 * 60 * 60 * 1000;

const saveDismissedAt = key => writeStored(key, String(Date.now()));
const isDismissed = (key, duration) => {
	const dismissedAt = readStored(key);
	return dismissedAt !== null && Date.now() - Number(dismissedAt) < duration;
};

// Offers to open a shared link (a node or a map view) in the app; Android only, and not inside an installed PWA.
export const initMeshCoreMapBanner = () => {
	const standalone = matchMedia('(display-mode: standalone)').matches;
	if (!isAndroid(navigator.userAgent) || standalone || !isMapLink(location.search)) return;

	if (isDismissed(MCMAP_DISMISSED_KEY, MCMAP_DISMISS_FOR_MS)) return;

	const banner = document.createElement('aside');
	banner.id = 'app-banner';
	banner.setAttribute('role', 'region');
	banner.setAttribute('aria-label', t('map:banners.app.title'));

	const text = document.createElement('div');
	text.className = 'app-banner-text';
	const title = document.createElement('strong');
	title.textContent = t('map:banners.app.title');
	const desc = document.createElement('span');
	desc.textContent = t('map:banners.app.text');
	text.append(title, desc);

	const open = document.createElement('a');
	open.className = 'app-banner-open';
	open.textContent = t('map:banners.app.open');
	open.href = buildAndroidIntentUrl({ host: location.host, pathname: location.pathname, search: location.search, fallbackUrl: `${GITHUB_URL}/releases/latest` });

	const dismiss = document.createElement('button');
	dismiss.type = 'button';
	dismiss.className = 'app-banner-dismiss';
	dismiss.textContent = t('common:notNow');
	dismiss.addEventListener('click', () => {
		saveDismissedAt(MCMAP_DISMISSED_KEY);
		banner.remove();
	});

	const actions = document.createElement('div');
	actions.className = 'app-banner-actions';
	actions.append(dismiss, open);

	banner.append(text, actions);
	document.body.append(banner);
};

// Advertises the app on the sites whose page carries the banner. It is for Android only, so iOS is left alone, and so is an installed PWA.
export const initPlayBanner = () => {
	const banner = document.getElementById('play-banner');
	const ios = (/iPad|iPhone|iPod/).test(navigator.userAgent);
	// One banner at a time: the offer to open a shared link in the app goes first.
	if (!banner || ios || matchMedia('(display-mode: standalone)').matches || document.getElementById('app-banner')) return;
	if (isDismissed(PLAY_DISMISSED_KEY, PLAY_DISMISS_FOR_MS)) return;

	const close = () => {
		saveDismissedAt(PLAY_DISMISSED_KEY);
		banner.remove();
	};
	banner.querySelector('.app-banner-dismiss').addEventListener('click', close);
	banner.querySelector('.play-badge').addEventListener('click', close);
	banner.hidden = false;
};
