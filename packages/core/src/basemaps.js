// Base map catalog shared by the website (MapLibre GL JS) and the mobile app (MapLibre Native): key requirements, default and fallback order, failures.
// Each of them turns the plain descriptors into its own style. The maps and what their providers allow are listed in basemap-config.js.
import { APP_BASEMAP_PRIORITY, BASEMAP_CATEGORIES, BASEMAP_DEFINITIONS, MAP_PROVIDERS, WEB_BASEMAP_PRIORITY } from './basemap-config.js';

export { BASEMAP_CATEGORIES, CARTO_DARK_NAME, CARTO_POSITRON_NAME, ESRI_HYBRID_NAME, MAPTILER_HYBRID_NAME, MAPTILER_OUTDOOR_NAME, OPENFREEMAP_NAME, OPENSTREETMAP_NAME } from './basemap-config.js';

export const normalizeBasemapSelection = value => (typeof value === 'string' && value ? value : null);

// Providers whose maps need a key. A visitor can enter their own (website: localStorage, app: settings); it replaces the one the server hands out,
// so a shared key that ran out of quota, or one the visitor's plan does not cover, does not lock the map.
export const API_KEY_PROVIDERS = Object.values(MAP_PROVIDERS).filter(provider => provider.apiKey).map(provider => provider.apiKey);

// Why a map failed, from the HTTP status of the failing request: 0 is a request that never got an answer (offline, timeout), undefined a failure
// without any status (e.g. the native map or a tile layer only says "failed"). Used to pick the explanation shown to the user.
// requiresKey: a map with an API key whose failure carries no status is most likely a rejected or exhausted key, so it is said so.
export const basemapFailureReason = (status, { requiresKey = false } = {}) => {
	if (status === 0) return 'network';
	if (status === 429) return 'limit';
	if ([401, 403, 498, 499].includes(status)) return 'denied';
	if (status >= 500) return 'server';
	return status === undefined && requiresKey ? 'keyRejected' : 'unknown';
};

const KEY_FAILURES = ['denied', 'limit', 'keyRejected'];

// key: whose API key the failure is about, 'ownKey' (entered by the user) or 'publicKey' (the site's, shared by everyone); null when it is not about a key.
const basemapFailure = (catalog, name, status) => {
	const { requires, usesOwnKey } = catalog.byName(name) ?? {};
	const reason = basemapFailureReason(status, { requiresKey: Boolean(requires) });
	const key = requires && KEY_FAILURES.includes(reason) ? (usesOwnKey ? 'ownKey' : 'publicKey') : null;

	return { reason, key };
};

export const basemapFailureKey = (catalog, name, status) => {
	const { reason, key } = basemapFailure(catalog, name, status);

	return key ? `basemap:failure.${key}.${reason}` : `basemap:failure.${reason}`;
};

export const isPublicKeyFailure = (catalog, name, status) => basemapFailure(catalog, name, status).key === 'publicKey';

// How a switcher marks one map. current: the user's own choice (following the default has its own entry); shownInstead: drawn because the wanted
// map failed. view: the result of resolveBasemap.
export const basemapItemState = (name, { wanted, active, usingFallback, followsDefault }, failures) => ({
	current: !followsDefault && name === wanted,
	failed: Object.hasOwn(failures, name),
	shownInstead: usingFallback && name === active,
});

// Keys end up in URLs, so only the characters providers actually issue are accepted.
const API_KEY_PATTERN = /^[\w.~-]{8,512}$/;

export const sanitizeApiKey = value => {
	const key = typeof value === 'string' ? value.trim() : '';
	return API_KEY_PATTERN.test(key) ? key : null;
};

export const sanitizeCustomApiKeys = raw => Object.fromEntries(API_KEY_PROVIDERS
	.map(({ id }) => [id, sanitizeApiKey(raw?.[id])])
	.filter(([, key]) => key));

// ownKeys: the ids of the keys that come from the user.
export const mergeApiKeys = (serverKeys, customKeys) => {
	const own = sanitizeCustomApiKeys(customKeys);

	return { ...serverKeys, ...own, ownKeys: Object.keys(own) };
};

// options: { esriApiKey, cartoApiKey, maptilerApiKey, ownKeys, maptilerHybridMapId, mapLanguage, cachesTiles, prefetches }. prefetches: the client fetches tiles
// ahead of the view and cannot stop, so the maps whose provider forbids that do not exist for it. Maps whose key is missing are left out of "basemaps",
// A client that caches tiles (cachesTiles, the app, which also has its own order of preference) shows the maps that forbid it as online only.
export const createBasemapCatalog = (options = {}) => {
	const keys = {
		...options,
		esriApiKey: options.esriApiKey?.trim() || null,
		mapLanguage: options.mapLanguage || 'local',
	};

	const providerOf = definition => MAP_PROVIDERS[definition.provider];
	const keyOf = definition => providerOf(definition).apiKey?.id;
	const isOnlineOnly = definition => Boolean(options.cachesTiles && !providerOf(definition).permanentCache);
	const isAvailable = definition => !keyOf(definition) || Boolean(keys[keyOf(definition)]);
	const isOffline = definition => Boolean(options.cachesTiles && providerOf(definition).offline);
	const definitions = BASEMAP_DEFINITIONS.filter(definition => !(options.prefetches && providerOf(definition).forbidsPrefetch));
	const basemaps = definitions.filter(isAvailable).map(definition => ({ ...definition, requires: keyOf(definition), usesOwnKey: Boolean(options.ownKeys?.includes(keyOf(definition))), logo: providerOf(definition).logo, offline: isOffline(definition), onlineOnly: isOnlineOnly(definition), url: definition.url(keys) }));
	const names = new Set(basemaps.map(basemap => basemap.name));

	const priority = options.cachesTiles ? APP_BASEMAP_PRIORITY : WEB_BASEMAP_PRIORITY;
	const fallbackChain = priority.filter(name => names.has(name));
	const defaultName = fallbackChain[0];

	// Every known map, the unavailable ones included, so a UI can list them as disabled instead of hiding them. Grouped by category; within a group the maps
	// of the priority list come first, in its order, then the others as they are defined (the sort is stable).
	const rank = ({ name }) => priority.includes(name) ? priority.indexOf(name) : priority.length;
	// disabled: no API key. offline: the app advertises offline use; onlineOnly: the app does not cache the map.
	const listed = definitions.map(definition => ({
		name: definition.name,
		group: definition.group,
		category: definition.category,
		offline: isOffline(definition),
		onlineOnly: isOnlineOnly(definition),
		disabled: !isAvailable(definition),
		isDefault: definition.name === defaultName,
	})).sort((a, b) => BASEMAP_CATEGORIES.indexOf(a.category) - BASEMAP_CATEGORIES.indexOf(b.category) || rank(a) - rank(b));

	return {
		basemaps,
		listed,
		defaultName,
		fallbackChain,
		byName: name => basemaps.find(basemap => basemap.name === name),
		isMissingKey: name => BASEMAP_DEFINITIONS.some(definition => definition.name === name && !isAvailable(definition)),
	};
};

// The tile addresses of a map of group 'tiles', one per subdomain. retinaSuffix replaces {r}.
export const rasterTileUrls = ({ url, subdomains }, retinaSuffix) => {
	const template = url.replace('{r}', retinaSuffix);

	return subdomains ? [...subdomains].map(subdomain => template.replace('{s}', subdomain)) : [template];
};

// Between a ratio of 1 and 2 (Windows scaling of 125%, browser zoom) MapLibre GL JS draws "@2x" tiles from their half-size copy, which blurs them.
// Other maps stay as they are: a denser canvas would only blur them.
export const basemapPixelRatio = ({ group, url }, devicePixelRatio) => {
	const hasDenseTiles = group === 'tiles' && url.includes('{r}');

	return hasDenseTiles && devicePixelRatio > 1 && devicePixelRatio < 2 ? 2 : devicePixelRatio;
};

// A map that failed for lack of a connection or because of the server is tried again, less often each time. A refusal (a rejected key) is not.
const BASEMAP_RETRY_MS = 60 * 1000;
const BASEMAP_RETRY_MAX_MS = 15 * BASEMAP_RETRY_MS;

export const basemapRetryDelay = attempts => Math.min(BASEMAP_RETRY_MS * 2 ** attempts, BASEMAP_RETRY_MAX_MS);

export const withoutBasemapFailure = (failures, name) => Object.fromEntries(Object.entries(failures).filter(([failed]) => failed !== name));

// Which map is wanted (the user's choice, else the default), which one is shown, and whether that is a fallback because the wanted one failed.
// followsDefault: the user has not pinned a map of their own. failures: { [mapName]: { status } } for the maps that failed to load in this session.
export const resolveBasemap = ({ catalog, selected, failures = {} }) => {
	const followsDefault = !(selected && catalog.byName(selected));
	const wanted = followsDefault ? catalog.defaultName : selected;
	const failed = name => Object.hasOwn(failures, name);
	const active = failed(wanted) ? catalog.fallbackChain.find(name => !failed(name)) ?? wanted : wanted;

	return { wanted, active, usingFallback: active !== wanted, followsDefault };
};

// A failure belongs to the address that failed: under the same name the other region or another key asks for something else, which deserves its own try.
// log: { [url]: { status } }. Returns what resolveBasemap takes: { [mapName]: { status } } for the maps of this catalog that failed.
export const failuresByName = (catalog, log) => Object.fromEntries(catalog.basemaps
	.filter(basemap => Object.hasOwn(log, basemap.url))
	.map(basemap => [basemap.name, log[basemap.url]]));

// Records a failure once (under a map name or an address); the same object comes back when the map is already known to have failed, which tells the caller there is nothing new to react to.
export const withBasemapFailure = (failures, name, status) => Object.hasOwn(failures, name) ? failures : { ...failures, [name]: { status } };
