import { pathSegments, totalDistance } from './geo.js';
import { lowerName, resolveNodeByQuery } from './node-utils.js';

export const splitRouteTokens = raw => raw.split(/[\n,>]+/).map(token => token.trim()).filter(Boolean);

// Repeaters and room servers.
const FORWARDING_TYPES = [2, 3];

// The node a token of a route means. A route goes over repeaters and a short key prefix fits many nodes, so one that forwards wins; a node named exactly like
// the token still comes first.
export const resolveRouteToken = (token, nodes) => {
	const lower = token.trim().toLowerCase();

	if ((/^[0-9a-f]+$/).test(lower) && !nodes.some(node => lowerName(node) === lower)) {
		const hop = nodes.find(node => FORWARDING_TYPES.includes(Number(node.type)) && node.public_key.startsWith(lower));
		if (hop) return hop;
	}

	return resolveNodeByQuery(token, nodes);
};

// The token still being typed at the end of route text; empty right after a separator.
export const lastRouteToken = raw => raw.split(/[\n,>]/).at(-1).trim();

// How a chosen node is written into route text: its name where that leads back to it, else the start of its key.
export const routeTokenForNode = (node, nodes) => {
	const byName = splitRouteTokens(node.adv_name).length === 1 && resolveRouteToken(node.adv_name, nodes)?.public_key === node.public_key;

	return byName ? node.adv_name : node.public_key.slice(0, 12);
};

// The node the route text ends with, null when it ends with nothing that leads to one.
export const lastRouteNode = (raw, nodes) => {
	const last = splitRouteTokens(raw).at(-1);

	return last ? resolveRouteToken(last, nodes) : null;
};

// Adds a token after those already written, separated by a comma as in the path field of the MeshCore app.
export const appendRouteToken = (raw, token) => {
	const written = raw.replace(/[\s,>]+$/, '');

	return written ? `${written}, ${token}` : token;
};

export const replaceLastRouteToken = (raw, token) => {
	const head = raw.slice(0, raw.length - raw.split(/[\n,>]/).at(-1).length);

	return `${head}${!head || head.endsWith('\n') ? '' : ' '}${token}`;
};

// Turns route text ("A, 3dae, bf83e1"; ">" and new lines separate too) into points and segments. Unresolved tokens keep node: null.
export const buildRoute = (raw, nodes) => {
	const tokens = splitRouteTokens(raw).map(token => ({ raw: token, node: resolveRouteToken(token, nodes) }));
	const points = tokens.filter(token => token.node).map(token => ({ lat: token.node.lat, lng: token.node.lon, label: token.node.adv_name }));
	const segments = pathSegments(points);

	return { tokens, points, segments, total: totalDistance(segments) };
};
