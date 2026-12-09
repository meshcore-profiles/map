// A point of a map tool, shared by the website and the app: { lat, lng, label } with the node's name as the label (null for a bare position).
// A point standing on a node also carries its public key, type and radio settings.
import { parseLatLng } from './geo.js';
import { findNodeNearLatLng, resolveNodeByQuery } from './node-utils.js';

export const pointFromCoords = ({ lat, lng }) => ({ lat, lng, label: null });

export const pointFromNode = node => ({ lat: node.lat, lng: node.lon, label: node.adv_name, key: node.public_key, type: node.type, radio: node.params });

// A point of a shared link: it keeps its position and takes the data of the node that stands there.
export const pointFromLink = ({ lat, lng }, nodes) => {
	const node = findNodeNearLatLng(nodes, lat, lng);

	return node ? { ...pointFromNode(node), lat, lng } : pointFromCoords({ lat, lng });
};

// What a user typed: "lat, lng", or a node name or key; null when it is neither.
export const pointFromText = (text, nodes) => {
	const coords = parseLatLng(text);
	if (coords) return pointFromCoords(coords);

	const node = resolveNodeByQuery(text, nodes);

	return node ? pointFromNode(node) : null;
};

// What of a typed point to suggest nodes for: nothing for coordinates, which already say where the point is.
export const suggestionQuery = text => parseLatLng(text) ? '' : text.trim();

export const describePoint = point => point.label ?? `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;

// How near two points without a node are to count as one spot (about a meter), so a second tap on the same place is not a new point.
const SAME_SPOT_DEGREES = 0.00001;

// Where a point already stands in a list: a node by its key, any other point by its position. -1 when it is not there.
export const indexOfSamePoint = (points, point) => points.findIndex(other => point.key && other.key
	? other.key === point.key
	: Math.abs(other.lat - point.lat) < SAME_SPOT_DEGREES && Math.abs(other.lng - point.lng) < SAME_SPOT_DEGREES);
