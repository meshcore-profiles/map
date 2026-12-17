import { resources } from '../../../global/services/i18n.js';

// The translations a page carries in its HTML. The embedded map needs only a few of them. The app's own files (locales/<lang>/mobile/) are never loaded here.
const PAGE_NAMESPACES = { embed: ['common', 'basemap', 'node', 'embed'] };
const SERVER_NAMESPACES = new Set(['error', 'meta', 'mourning']);

const bundles = new Map();

export default (lng, page = 'map') => {
	const cacheKey = `${page}:${lng}`;
	let bundle = bundles.get(cacheKey);
	if (!bundle) {
		const wanted = PAGE_NAMESPACES[page];
		bundle = Object.fromEntries(Object.entries(resources[lng]).filter(([ns]) => wanted ? wanted.includes(ns) : !SERVER_NAMESPACES.has(ns)));
		bundles.set(cacheKey, bundle);
	}

	return bundle;
};
