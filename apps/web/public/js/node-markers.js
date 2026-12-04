/* global L */
import * as ntools from './node-utils.js';
import { NODE_STATUSES } from '/core/nodes.js';
import { NODE_TYPE_ICON_NAMES } from '/core/colors.js';

const createIcon = (html, className) => L.divIcon({ html, className, iconSize: [32, 32], iconAnchor: [17, 17], popupAnchor: [0, -16] });

const clientIcons = new Map();
const getClientIcon = (text, color) => {
	const cacheKey = text + '|' + color;
	let icon = clientIcons.get(cacheKey);
	if (!icon) {
		icon = createIcon(ntools.clientIconSvg(text, color), 'svg-node-icon');
		clientIcons.set(cacheKey, icon);
	}

	return icon;
};

const typeIcons = Object.fromEntries(NODE_STATUSES.map(status => [status,
	Object.fromEntries([2, 3, 4].map(type => [type,
		createIcon(`<svg width="32" height="32"><use href="/icons/node-types.svg#${NODE_TYPE_ICON_NAMES[type]}"></use></svg>`, `svg-node-icon update-${status}`),
	])),
]));

export const createNodeMarker = node => {
	const icon = node.type === 1 ? getClientIcon(ntools.getNameIconLabel(node.adv_name), ntools.getColourForName(node.adv_name)) : typeIcons[node.status][node.type];
	return L.marker([node.lat, node.lon], { icon, title: node.adv_name });
};
