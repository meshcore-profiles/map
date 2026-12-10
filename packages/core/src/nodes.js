import { bytesToHex, lowerName } from './node-utils.js';
import { createRadioMatcher, RADIO_FILTER_KEYS, radioValue } from './radio-filter-utils.js';

export const NODE_TYPES = ['1', '2', '3', '4'];
export const NODE_TYPE_KEYS = { 1: 'client', 2: 'repeater', 3: 'roomServer', 4: 'sensor' };
export const CONTACT_ADDABLE_TYPES = [1, 2, 3];
export const NODE_STATUSES = ['none', 'recent', 'stale', 'old', 'extinct'];
export const CLUSTERING_ZOOM = { min: 10, max: 17, default: 11 };
export const MS_PER_DAY = 86400000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// The days without an update after which a node gets the next status.
export const STATUS_AGE_DAYS = { stale: 5, old: 10, extinct: 20 };

export const createStatusThresholds = (now = Date.now()) => ({
	stale: now - STATUS_AGE_DAYS.stale * MS_PER_DAY,
	old: now - STATUS_AGE_DAYS.old * MS_PER_DAY,
	extinct: now - STATUS_AGE_DAYS.extinct * MS_PER_DAY,
});

// The API sends the dates as MessagePack timestamps, which arrive as Date objects already.
const toDate = value => value instanceof Date ? value : new Date(value);

// Status only applies to nodes from an automatic source (source starts with "u").
const getNodeUpdateStatus = (source, updated, thresholds) => {
	if (source[0] !== 'u') return 'none';

	if (updated < thresholds.extinct) return 'extinct';
	if (updated < thresholds.old) return 'old';
	if (updated < thresholds.stale) return 'stale';
	return 'recent';
};

// Tens of thousands of nodes share a few hundred radio settings, so equal ones are one object: { params, radio }.
const shareRadio = (shared, params) => {
	const key = `${params?.freq}|${params?.sf}|${params?.cr}|${params?.bw}`;
	let entry = shared.get(key);
	if (!entry) {
		const radio = {};
		for (const name of RADIO_FILTER_KEYS) radio[name] = radioValue(params, name);
		shared.set(key, entry = { params, radio });
	}

	return entry;
};

// The node of the app and the website from one of the API, which has shortened keys. It is a new object with every field in one place, which engines
// handle far better than renaming the keys of the received one. shared: pass the same map for the nodes of one set.
export const prepareNode = (raw, thresholds, shared = new Map()) => {
	const { params, radio } = shareRadio(shared, raw.p);
	const updatedDate = raw.ud && toDate(raw.ud);

	return {
		public_key: raw.pk && bytesToHex(raw.pk),
		type: raw.t,
		// Some nodes advertise their name with spaces or a tab around it, which would push it out of line wherever it is shown.
		adv_name: raw.n?.trim(),
		last_advert: raw.la,
		inserted_date: raw.id,
		updated_date: raw.ud,
		source: raw.s,
		lat: raw.lat,
		lon: raw.lon,
		params,
		preset: params,
		radio,
		status: getNodeUpdateStatus(raw.s, toDate(raw.ud).getTime(), thresholds),
		insertDate: toDate(raw.id),
		updatedDate,
	};
};

// "52.229676, 21.012229". Built when shown, not kept on every node.
export const formatCoords = node => `${Number(node.lat.toFixed(6))}, ${Number(node.lon.toFixed(6))}`;

const createNodeIndex = () => ({
	byType: {},
	radioOptions: Object.fromEntries(RADIO_FILTER_KEYS.map(key => [key, new Set()])),
});

const indexNode = (index, node) => {
	(index.byType[node.type] ??= []).push(node);
	for (const key of RADIO_FILTER_KEYS) index.radioOptions[key].add(node.radio[key]);
};

export const prepareNodes = (rawNodes, now = Date.now()) => {
	const thresholds = createStatusThresholds(now);
	const index = createNodeIndex();
	const shared = new Map();
	const nodes = rawNodes.map(raw => {
		const node = prepareNode(raw, thresholds, shared);
		indexNode(index, node);

		return node;
	});

	return { nodes, ...index };
};

const yieldToEventLoop = () => new Promise(resolve => setTimeout(resolve, 0));

// Same result as prepareNodes, but hands the thread back every chunkSize nodes so a UI thread sharing it stays responsive.
// onNode(node) runs for each prepared node, onProgress(done, total) before each hand-back; either may throw to stop the work.
export const prepareNodesAsync = async (rawNodes, { now = Date.now(), chunkSize = 2000, yieldTurn = yieldToEventLoop, onNode, onProgress } = {}) => {
	const thresholds = createStatusThresholds(now);
	const index = createNodeIndex();
	const shared = new Map();
	const nodes = new Array(rawNodes.length);

	for (let i = 0; i < rawNodes.length; i++) {
		const node = nodes[i] = prepareNode(rawNodes[i], thresholds, shared);
		indexNode(index, node);
		onNode?.(node);
		if ((i + 1) % chunkSize === 0) {
			onProgress?.(i + 1, rawNodes.length);
			await yieldTurn();
		}
	}

	return { nodes, ...index };
};

// The item count of a MessagePack array and where its first item starts.
const readArrayHeader = bytes => {
	const type = bytes[0];
	if (type >= 0x90 && type <= 0x9f) return { total: type - 0x90, offset: 1 };
	if (type !== 0xdc && type !== 0xdd) throw new Error('Not a node set.');

	const offset = type === 0xdc ? 3 : 5;
	let total = 0;
	for (let i = 1; i < offset; i++) total = total * 256 + bytes[i];

	return { total, offset };
};

// How often the clock is looked at while a slice runs.
const CLOCK_STRIDE = 64;

// Unpacks and prepares a node set (a MessagePack array without records) in one pass, node by node, handing the thread back after every sliceMs of work.
// Unpacking it whole first would hold a UI thread for as long as that takes. unpackMultiple is msgpackr's; onNode and onProgress as in prepareNodesAsync.
export const decodeNodesAsync = async (bytes, { unpackMultiple, now = Date.now(), sliceMs = 24, clock = Date.now, yieldTurn = yieldToEventLoop, onNode, onProgress }) => {
	const thresholds = createStatusThresholds(now);
	const index = createNodeIndex();
	const shared = new Map();
	const header = readArrayHeader(bytes);
	const { total } = header;
	let { offset } = header;
	const nodes = [];

	while (nodes.length < total) {
		if (offset >= bytes.length) throw new Error(`The node set ends after ${nodes.length} of ${total} nodes.`);

		const started = clock();
		let read = bytes.length - offset;
		unpackMultiple(bytes.subarray(offset), (raw, start, end) => {
			const node = prepareNode(raw, thresholds, shared);
			indexNode(index, node);
			onNode?.(node);
			nodes.push(node);
			if (nodes.length < total && (nodes.length % CLOCK_STRIDE !== 0 || clock() - started < sliceMs)) return true;

			read = end;
			return false;
		});
		offset += read;

		if (nodes.length < total) {
			onProgress?.(nodes.length, total);
			await yieldTurn();
		}
	}

	return { nodes, ...index };
};

// A day written as YYYY-MM-DD in milliseconds, or NaN while the text is not a date.
export const parseDay = text => DATE_PATTERN.test(text) ? Date.parse(text) : NaN;

export const createDefaultFilters = () => ({
	nodeFilter: [...NODE_TYPES],
	radioFilters: Object.fromEntries(RADIO_FILTER_KEYS.map(key => [key, null])),
	fromDate: '',
	fromInsertDate: '',
	clusteringZoom: CLUSTERING_ZOOM.default,
});

export const collectFilteredNodes = (filters, byType) => {
	const fromDate = new Date(filters.fromDate);
	const fromInsertDate = new Date(filters.fromInsertDate);
	const matchesRadio = createRadioMatcher(filters.radioFilters);

	const result = [];
	for (const type of filters.nodeFilter) {
		const typeNodes = byType[type];
		if (!typeNodes) continue;

		for (const node of typeNodes) {
			if (node.updatedDate ? node.updatedDate <= fromDate : node.insertDate <= fromDate) continue;
			if (node.insertDate <= fromInsertDate) continue;
			if (!matchesRadio(node.radio)) continue;
			result.push(node);
		}
	}

	return result;
};

const nameCollator = new Intl.Collator();

// The first `limit` matches in name order, collected node by node. Keeps a small sorted window instead of sorting every match (a one-letter query hits
// most of the map).
const createSearch = (query, limit) => {
	const lower = query.toLowerCase();
	const top = [];
	const add = node => {
		if (!lowerName(node).includes(lower) && !node.public_key.startsWith(lower)) return;
		if (top.length === limit && nameCollator.compare(node.adv_name, top[limit - 1].adv_name) >= 0) return;

		let index = top.length;
		while (index > 0 && nameCollator.compare(node.adv_name, top[index - 1].adv_name) < 0) index--;
		top.splice(index, 0, node);
		if (top.length > limit) top.pop();
	};

	return { empty: !lower || limit < 1, add, top };
};

export const searchNodes = (nodes, query, limit = 20) => {
	const search = createSearch(query, limit);
	if (!search.empty) for (const node of nodes) search.add(node);

	return search.top;
};

// Same result as searchNodes, but hands the thread back after every sliceMs of work, so typing stays responsive on a UI thread sharing it.
// Resolves to null once the signal aborts.
export const searchNodesAsync = async (nodes, query, { limit = 20, sliceMs = 12, clock = Date.now, yieldTurn = yieldToEventLoop, signal } = {}) => {
	const search = createSearch(query, limit);
	let started = clock();

	for (let i = 0; !search.empty && i < nodes.length; i++) {
		search.add(nodes[i]);
		if ((i + 1) % CLOCK_STRIDE !== 0 || clock() - started < sliceMs) continue;

		await yieldTurn();
		if (signal?.aborted) return null;
		started = clock();
	}

	return signal?.aborted ? null : search.top;
};

const TIME_UNITS = [
	{ key: 'year', limit: 31536000 },
	{ key: 'month', limit: 2592000 },
	{ key: 'day', limit: 86400 },
	{ key: 'hour', limit: 3600 },
	{ key: 'minute', limit: 60 },
	{ key: 'second', limit: 1 },
];

// Returns { count, unit } or null when under a second; translating it is up to the caller.
export const timeAgoParts = (msec, now = Date.now()) => {
	const seconds = Math.floor((now - msec) / 1000);

	for (const unit of TIME_UNITS) {
		const count = Math.floor(seconds / unit.limit);
		if (count >= 1) return { count, unit: unit.key };
	}

	return null;
};

// "3 hours ago"; t comes from the caller (the website and the app each have their own).
export const formatTimeAgo = (msec, t) => {
	const ago = timeAgoParts(msec);

	return ago ? t(`common:time.ago.${ago.unit}`, { count: ago.count }) : t('common:time.justNow');
};

// Periods of the "new nodes" statistics (24h, 7d, 30d), in days.
export const STATS_PERIOD_DAYS = { '24h': 1, '7d': 7, '30d': 30 };

export const nodesInsertedSince = (nodes, days, now = Date.now()) => {
	const threshold = now - days * MS_PER_DAY;
	return nodes.filter(node => node.insertDate.getTime() > threshold);
};

// Midnight of a day written as YYYY-MM-DD on this device, or NaN while the text is not a date.
const localDayStart = text => Number.isNaN(parseDay(text)) ? NaN : new Date(`${text}T00:00:00`).getTime();

// The time span of two days as typed, both counted whole; an empty or unfinished date leaves that side open.
export const localDayRange = (fromText, toText) => {
	const from = localDayStart(fromText);
	const to = localDayStart(toText);

	return { from: Number.isNaN(from) ? -Infinity : from, to: Number.isNaN(to) ? Infinity : new Date(to).setHours(23, 59, 59, 999) };
};

// Nodes added to the map within { from, to } (milliseconds, inclusive), the newest first.
export const nodesInsertedBetween = (nodes, { from = -Infinity, to = Infinity } = {}) => nodes
	.filter(node => node.insertDate.getTime() >= from && node.insertDate.getTime() <= to)
	.sort((a, b) => b.insertDate - a.insertDate);

export const countByType = nodes => {
	let clients = 0, repeaters = 0, roomServers = 0;
	for (const node of nodes) {
		if (node.type === 1) clients++;
		else if (node.type === 2) repeaters++;
		else if (node.type === 3) roomServers++;
	}

	return { clients, repeaters, roomServers };
};
