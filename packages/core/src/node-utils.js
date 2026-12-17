import { formatDecimal } from './format.js';

export const escapeHtml = html => html.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const byteToHex = new Array(256).fill(0).map((_, i) => i.toString(16).padStart(2, '0'));

export const bytesToHex = bytes => {
	const octets = new Array(bytes.length);
	for (let i = 0; i < bytes.length; i++) octets[i] = byteToHex[bytes[i]];

	return octets.join('');
};

// Math.imul keeps the multiplication in 32 bits without BigInt, which matters when every client node on the map is hashed.
const fnv1aHash = str => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 0x01000193);

	return hash >>> 0;
};

export const getHueForName = name => fnv1aHash(name) % 360;

export const getColorForName = (name, saturation = 60, lightness = 50) => `hsl(${getHueForName(name)}deg, ${saturation}%, ${lightness}%)`;

// First code point, not UTF-16 unit: [0] or charAt(0) would cut a surrogate pair in half (e.g. 🛰, 𝗠) and produce invalid JSON/UTF-8.
const firstChar = text => text ? String.fromCodePoint(text.codePointAt(0)) : '';

export const getNameIconLabel = name => {
	if (typeof name !== 'string' || name.length === 0) return '';

	const match = name.match(/\p{Emoji_Presentation}/u);
	if (!match) {
		name = name.trim();
		const segments = name.split(' ');
		if (segments.length === 1) return firstChar(name);
		return `${firstChar(segments.at(0))}${firstChar(segments.at(-1))}`;
	}

	return match[0];
};

// Geometry of a client marker (a colored disc with the label of the node's name), in viewBox units. The site draws it as SVG, the app rasterizes the label with the same numbers.
export const CLIENT_ICON = { size: 512, fontSize: 185, emojiFontSize: 290 };

// A lone emoji gets the whole disc, letters and initials a smaller size so two of them fit.
export const clientIconFontSize = label => (/^\p{Emoji_Presentation}$/u).test(label) ? CLIENT_ICON.emojiFontSize : CLIENT_ICON.fontSize;

export const clientIconSvg = (label, color) => `<svg viewBox="0 0 ${CLIENT_ICON.size} ${CLIENT_ICON.size}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="${CLIENT_ICON.size / 2}" cy="${CLIENT_ICON.size / 2}" rx="${CLIENT_ICON.size / 2}" ry="${CLIENT_ICON.size / 2}" fill="${color}"/><text x="${CLIENT_ICON.size / 2}" y="${CLIENT_ICON.size / 2}" dominant-baseline="central" text-anchor="middle" fill="#fff" font-size="${clientIconFontSize(label)}" font-weight="bold" font-family="sans-serif">${escapeHtml(label)}</text></svg>`;

export const truncateKey = (key, visibleChars = 10) => `${key.slice(0, visibleChars)}...${key.slice(-visibleChars)}`;

export const formatBytes = bytes => {
	if (bytes < 1024) return `${bytes} B`;

	const units = ['KB', 'MB', 'GB'];
	let value = bytes;
	let unitIndex = -1;

	do {
		value /= 1024;
		unitIndex++;
	} while (value >= 1024 && unitIndex < units.length - 1);

	return `${formatDecimal(value, 1)} ${units[unitIndex]}`;
};

const lowerNames = new WeakMap();

// Lowercased once per node: searches run over every node of the map, on each keystroke or for each point of a route.
export const lowerName = node => {
	let name = lowerNames.get(node);
	if (name === undefined) lowerNames.set(node, name = node.adv_name.toLowerCase());

	return name;
};

// The node a typed text means: the one with that name, else the first whose key starts with it, else the first whose name contains it.
export const resolveNodeByQuery = (query, nodes) => {
	const lower = query.trim().toLowerCase();
	if (!lower) return null;

	let byKey = null;
	let byName = null;
	for (const node of nodes) {
		const name = lowerName(node);
		if (name === lower) return node;
		if (byKey) continue;

		if (node.public_key.startsWith(lower)) byKey = node;
		else if (!byName && name.includes(lower)) byName = node;
	}

	return byKey ?? byName;
};

const URL_POINT_MATCH_TOLERANCE = 0.0001;

export const findNodeNearLatLng = (nodes, lat, lng) =>
	nodes.find(n => Math.abs(n.lat - lat) < URL_POINT_MATCH_TOLERANCE && Math.abs(n.lon - lng) < URL_POINT_MATCH_TOLERANCE) || null;
