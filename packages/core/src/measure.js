// Labels of the points of a distance measurement, shared by the website and the app.
import { truncateKey } from './node-utils.js';

// How a node's point is labeled: its name, the first 1-3 bytes of its public key (as in repeater path hashes), or a short key.
export const MEASURE_LABEL_MODES = ['name', '1', '2', '3', 'mid'];
const LABEL_KEYS = { name: 'name', 1: 'bytes1', 2: 'bytes2', 3: 'bytes3', mid: 'mid' };

export const measureLabelModeKey = mode => `measure:labelModes.${LABEL_KEYS[mode]}`;

// key: the public key of the node under the point, if any; fallback: for a point with no name of its own.
export const measurePointLabel = ({ mode, key, name, fallback }) => {
	if (mode === 'mid' && key) return truncateKey(key, 6);
	if (mode !== 'name' && key) return key.slice(0, Number(mode) * 2);

	return name || fallback;
};

// The path field of the MeshCore app: the first 1-3 bytes of the public key of every hop, in hex, separated by commas.
export const PATH_HASH_SIZES = [1, 2, 3];
export const DEFAULT_PATH_HASH_SIZE = 2;
// How many hops the 64-byte path of a packet holds at each hash size.
const PATH_HOP_LIMITS = { 1: 63, 2: 32, 3: 21 };
// Companions and sensors do not forward packets.
const NON_FORWARDING_TYPES = [1, 4];

// The path along the measured points. Only nodes that can forward are hops; the other points are counted as skipped.
export const buildMeshCorePath = (points, size) => {
	const hops = points.filter(point => point.key && !NON_FORWARDING_TYPES.includes(Number(point.type)));

	return {
		text: hops.map(point => point.key.slice(0, size * 2)).join(','),
		skipped: points.length - hops.length,
		maxHops: PATH_HOP_LIMITS[size],
		tooLong: hops.length > PATH_HOP_LIMITS[size],
	};
};
