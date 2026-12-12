import { NODE_TYPE_ICON_NAMES } from '/core/colors.js';
import { clientIconSvg, getColourForName, getNameIconLabel } from '/core/node-utils.js';

export * from '/core/node-utils.js';

// The marker of a node, on the map and in lists: the icon of its type (colored by the update-<status> class around it), or the disc of a client.
export const nodeIconSvg = (node, attributes = '') => node.type === 1
	? clientIconSvg(getNameIconLabel(node.adv_name), getColourForName(node.adv_name))
	: `<svg ${attributes}><use href="/icons/node-types.svg#${NODE_TYPE_ICON_NAMES[node.type]}"></use></svg>`;

export const formatDateTime = date => date.toLocaleString(navigator.languages || navigator.language);

export const formatTime = date => date.toLocaleTimeString(navigator.languages || navigator.language);
