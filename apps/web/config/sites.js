import { SITES, GITHUB_URL, PLAY_URL } from '@meshcore-map/core/sites';
import { DELETION_EMAIL } from '@meshcore-map/core/deletion';
import { ORGANIZATIONS } from '../../../global/utils/seo.js';
const DISCORD_URL = 'https://meshcorepolska.org/discord';

// Site data shared with the mobile app lives in packages/core/src/sites.js; this file adds what only the server and the views need.
const withBrand = shared => ({
	...shared,
	githubUrl: GITHUB_URL,
	playUrl: PLAY_URL,
	discordUrl: DISCORD_URL,
	brandNameHtml: shared.brandAccent ? shared.brandName.replace(shared.brandAccent, `<strong>${shared.brandAccent}</strong>`) : shared.brandName,
});

const poland = {
	...withBrand(SITES.pl),
	defaultLanguage: 'pl',
	theme: 'poland',
	themeColor: '#95010b',
	backgroundColor: '#14171f',
	languageSwitcher: 'none',
	showRegionToggle: true,
	domain: new URL(SITES.pl.origin).host,
	playBanner: true,
	flasherPlayBanner: false,
	deletionEmail: DELETION_EMAIL,
	organization: ORGANIZATIONS.pl,
	currency: 'PLN',
	favicon: 'https://meshcorepolska.org/favicon.ico',
	icon512: 'https://meshcorepolska.org/images/logo/android-chrome-512x512.png',
	iconMaskable: 'https://meshcorepolska.org/images/logo/maskable-512x512.png',
	appleIcon: 'https://meshcorepolska.org/images/logo/apple-touch-icon.png',
};

const global = {
	...withBrand(SITES.all),
	defaultLanguage: 'en',
	theme: 'global',
	themeColor: '#4f46e5',
	backgroundColor: '#050822',
	languageSwitcher: 'dropdown',
	showRegionToggle: false,
	domain: new URL(SITES.all.origin).host,
	playBanner: true,
	deletionEmail: DELETION_EMAIL,
	crossLinks: { pl: SITES.pl.origin },
	shortName: 'MeshCore',
	organization: ORGANIZATIONS.global,
	currency: 'USD',
	favicon: '/favicon.ico',
	icon512: '/images/logo/android-chrome-512x512.png',
	iconMaskable: '/images/logo/maskable-512x512.png',
	appleIcon: '/images/logo/apple-touch-icon.png',
};

const HOSTS = {
	[poland.domain]: poland,
	[global.domain]: global,
};

export { poland, global, HOSTS, poland as default };
