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
