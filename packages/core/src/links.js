// The links to the map: what the website and the app put into a shared address, and how both read it back.
import { MAX_EMBED_NODES } from './embed.js';
import { parseSharedFilters } from './filter-share.js';
import { splitRouteTokens } from './route.js';
import { MAX_VIEW_ZOOM } from './sites.js';

const KEY_PATTERN = /^[0-9a-f]{64}$/i;
const MAX_MEASURE_POINTS = 100;
const MAX_ROUTE_TOKENS = 100;
const MAX_OWNER_LENGTH = 64;
const MAX_SEARCH_LENGTH = 100;
// The order of the values after the position in ?coverage=.
const COVERAGE_FIELDS = ['txHeight', 'rxHeight', 'freq', 'resolution', 'margin', 'erp', 'sf', 'bw'];

const parseQuery = query => Object.fromEntries(query.split('&').filter(Boolean).map(pair => {
	const [name, ...rest] = pair.split('=');
	try {
		return [decodeURIComponent(name), decodeURIComponent(rest.join('=').replace(/\+/g, ' '))];
	} catch {
		return [name, ''];
	}
}));

const toNumber = text => {
	if (text === undefined || String(text).trim() === '') return null;

	const value = Number(text);
	return Number.isFinite(value) ? value : null;
};

const toPoint = (latText, lngText) => {
	const lat = toNumber(latText);
	const lng = toNumber(lngText);

	return lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
};

const formatPoint = ({ lat, lng }) => `${lat.toFixed(5)},${lng.toFixed(5)}`;

export const buildMeasureQuery = points => `measure=${points.map(formatPoint).join(';')}`;

// "lat,lng;lat,lng": the readable points, possibly none.
export const parseMeasure = value => String(value ?? '').split(';').map(pair => toPoint(...pair.split(','))).filter(Boolean).slice(0, MAX_MEASURE_POINTS);

// ?route=<token,token>: the nodes of a route in order, each a name, a public key or the start of one. raw: route text as typed.
export const buildRouteQuery = raw => `route=${splitRouteTokens(raw).map(encodeURIComponent).join(',')}`;

// The route text a link asks for, or null.
export const parseRoute = value => splitRouteTokens(String(value ?? '')).slice(0, MAX_ROUTE_TOKENS).join(', ') || null;

// heights: [a, b] as typed in the form.
export const buildTerrainQuery = (points, heights) => `terrain=${points.map((point, i) => `${formatPoint(point)},${heights[i]}`).join(';')}`;

// { a, b, heightA, heightB } (a missing height is null), or null without both points.
export const parseTerrain = value => {
	const [first, second] = String(value ?? '').split(';').map(part => part.split(','));
	if (!second) return null;

	const a = toPoint(first[0], first[1]);
	const b = toPoint(second[0], second[1]);

	return a && b ? { a, b, heightA: toNumber(first[2]), heightB: toNumber(second[2]) } : null;
};

// form: the values of the coverage form, as typed.
export const buildCoverageQuery = (origin, form) => `coverage=${[formatPoint(origin), ...COVERAGE_FIELDS.map(field => form[field])].join(',')}`;

// { origin, form }, where form holds only the fields the link gives a usable value for; null without a position.
export const parseCoverage = value => {
	const [lat, lng, ...values] = String(value ?? '').split(',');
	const origin = toPoint(lat, lng);
	if (!origin) return null;

	const form = {};
	COVERAGE_FIELDS.forEach((field, i) => {
		const usable = field === 'resolution' ? (/^[a-z]+$/).test(values[i] ?? '') : toNumber(values[i]) !== null;
		if (usable) form[field] = values[i];
	});

	return { origin, form };
};

// ?nodes=<key,key>&profile=<owner>: the nodes of one operator, as meshcoreprofiles.com links them.
export const parsePreviewNodes = (nodes, profile) => {
	const keys = String(nodes ?? '').split(',').map(key => key.trim().toLowerCase()).filter(key => KEY_PATTERN.test(key)).slice(0, MAX_EMBED_NODES);

	return keys.length ? { keys, owner: String(profile ?? '').trim().slice(0, MAX_OWNER_LENGTH) } : null;
};

// ?lat=&lon=&zoom=: { lat, lon, zoom } (a missing or impossible zoom is null), or null without a position.
export const parseView = ({ lat, lon, zoom }) => {
	const point = toPoint(lat, lon);
	if (!point) return null;

	const level = toNumber(zoom);
	return { lat: point.lat, lon: point.lng, zoom: level !== null && level >= 0 && level <= MAX_VIEW_ZOOM ? level : null };
};

// ?view=globe|terrain&tilt=<degrees>&heading=<degrees>: how the website looks at the map. A 2D map needs none of it.
const TILTED_VIEWS = ['globe', 'terrain'];
export const MAX_TILT = 80;

export const buildCameraParams = ({ view, tilt, heading }) => TILTED_VIEWS.includes(view)
	? { view, tilt: Math.round(tilt), ...(Math.round(heading) !== 0 && { heading: Math.round(heading) }) }
	: {};

// { view, tilt, heading } (a missing or impossible tilt is null), or null for a link without a view.
export const parseCamera = ({ view, tilt, heading }) => {
	if (!TILTED_VIEWS.includes(view)) return null;

	const degrees = toNumber(tilt);
	return { view, tilt: degrees !== null && degrees >= 0 && degrees <= MAX_TILT ? degrees : null, heading: (toNumber(heading) ?? 0) % 360 };
};

// ?q=<text>: what is typed into the search of the website. Both return an empty result for a blank text.
export const parseSearch = value => String(value ?? '').trim().slice(0, MAX_SEARCH_LENGTH);

export const buildSearchQuery = text => {
	const query = parseSearch(text);

	return query && new URLSearchParams({ q: query }).toString().replaceAll('%2C', ',');
};

// What a link to the map asks for, from the same parameters the website mirrors into its URL: an object with any of
// { node } or { view: { lat, lon, zoom } }, { filters } (see parseSharedFilters), { measure: points }, { route: text }, { terrain }, { coverage },
// { preview: { keys, owner } }.
// null when there is nothing of that. Accepts https links and custom-scheme links alike.
export const parseMapLink = url => {
	const query = String(url ?? '').split('#')[0].split('?')[1];
	if (!query) return null;

	const params = parseQuery(query);
	const node = KEY_PATTERN.test(params.node ?? '') ? params.node.toLowerCase() : null;
	const measure = parseMeasure(params.measure);
	const found = {
		node,
		view: node ? null : parseView(params),
		filters: parseSharedFilters(params),
		measure: measure.length ? measure : null,
		route: parseRoute(params.route),
		terrain: parseTerrain(params.terrain),
		coverage: parseCoverage(params.coverage),
		preview: parsePreviewNodes(params.nodes, params.profile),
	};
	const entries = Object.entries(found).filter(([, value]) => value);

	return entries.length ? Object.fromEntries(entries) : null;
};
