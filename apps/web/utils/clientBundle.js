import { resources } from '../../../global/services/i18n.js';

// The translations a page carries in its HTML. The app's own files stay on the server, and the embedded map needs only a few of the rest.
const APP_ONLY = new Set(['mobile', 'onboarding', 'location', 'offlineAreas', 'appChangelog']);
const PAGE_NAMESPACES = { embed: ['common', 'basemap', 'node', 'embed'] };

const bundles = new Map();

export default (lng, page = 'map') => {
	const cacheKey = `${page}:${lng}`;
	let bundle = bundles.get(cacheKey);
	if (!bundle) {
		const wanted = PAGE_NAMESPACES[page];
		bundle = Object.fromEntries(Object.entries(resources[lng]).filter(([ns]) => wanted ? wanted.includes(ns) : !APP_ONLY.has(ns)));
		bundles.set(cacheKey, bundle);
	}

	return bundle;
};
