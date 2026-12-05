import { discColor, discHue, discImageName } from '@meshcore-map/core/client-discs';
import { NODE_TYPE_ICON_NAMES } from '@meshcore-map/core/colors';
import { getNameIconLabel } from '@meshcore-map/core/node-utils';

// Letters the map's glyph font covers, drawn by the map itself on a disc image. Anything else (emoji, symbols, other scripts) is rasterized below together
// with its disc, once per label and disc color: a marker has to be one image or one symbol, or its label shows through a marker lying on top of it.
const TEXT_LABEL = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]+$/u;

const labelCache = new WeakMap();

// Computed once per node: the label regexes would otherwise run for every node on each filter change.
export const splitClientLabel = node => {
	let split = labelCache.get(node);
	if (!split) {
		const label = getNameIconLabel(node.adv_name);
		split = !label ? { text: '', glyph: '' } : TEXT_LABEL.test(label) ? { text: label, glyph: '' } : { text: '', glyph: label };
		labelCache.set(node, split);
	}

	return split;
};

export const glyphImageName = (glyph, hue) => `glyph-${hue}-${Array.from(glyph, char => char.codePointAt(0).toString(16)).join('-')}`;

const clientMarker = node => {
	const { text, glyph } = splitClientLabel(node);
	const hue = discHue(node.adv_name);
	// color: of the disc under a rasterized marker, which shows until its image is ready.
	if (glyph) return { icon: glyphImageName(glyph, hue), label: '', color: discColor(hue) };

	return { icon: text ? discImageName(hue) : 'client-glyph', label: text, color: '' };
};

export const toFeature = node => {
	const marker = node.type === 1 ? clientMarker(node) : { icon: `${NODE_TYPE_ICON_NAMES[node.type]}-${node.status}`, label: '', color: '' };

	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [node.lon, node.lat] },
		// order: a marker further south lies on top, as on the website.
		properties: { key: node.public_key, type: node.type, order: -node.lat, ...marker },
	};
};

const textCache = new WeakMap();

// The feature of a node as text, written once per node (while the set is decoded, slice by slice), so showing tens of thousands of nodes or changing
// filters only joins strings instead of holding the JS thread to serialize them all at once.
export const featureText = node => {
	let text = textCache.get(node);
	if (text === undefined) textCache.set(node, text = JSON.stringify(toFeature(node)));

	return text;
};

export const featureCollectionText = nodes => `{"type":"FeatureCollection","features":[${nodes.map(featureText).join(',')}]}`;
