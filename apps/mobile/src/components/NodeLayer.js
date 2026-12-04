import { memo, useMemo } from 'react';
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { discColor, discHue, discImageName } from '@meshcore-map/core/client-discs';
import { useTheme } from '../state/ThemeContext';
import { NODE_TYPE_ICON_NAMES } from '@meshcore-map/core/colors';
import { CLIENT_CIRCLE_DP, CLIENT_ICON_SIZE, CLIENT_LABEL_DP, glyphImageName, splitClientLabel } from './clientGlyphs';

const featureCache = new WeakMap();

// Where markers may lie on top of each other (nothing clusters them any more) they are drawn one after another, which costs a draw call or two each,
// so never further out than this.
const MIN_SORTED_ZOOM = 11;

const clientMarker = node => {
	const { text, glyph } = splitClientLabel(node);
	const hue = discHue(node.adv_name);
	// color: of the disc under a rasterized marker, which shows until its image is ready.
	if (glyph) return { icon: glyphImageName(glyph, hue), label: '', color: discColor(hue) };

	return { icon: text ? discImageName(hue) : 'client-glyph', label: text, color: '' };
};

// GeoJSON feature built once per node, so changing filters does not recompute labels, colors and coordinates.
const toFeature = node => {
	let feature = featureCache.get(node);
	if (!feature) {
		const marker = node.type === 1 ? clientMarker(node) : { icon: `${NODE_TYPE_ICON_NAMES[node.type]}-${node.status}`, label: '', color: '' };
		feature = {
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [node.lon, node.lat] },
			// order: a marker further south lies on top, as on the website.
			properties: { key: node.public_key, type: node.type, order: -node.lat, ...marker },
		};
		featureCache.set(node, feature);
	}

	return feature;
};

const createThemedPaints = ({ accent, accentBright }) => ({
	clusterHalo: {
		'circle-color': accent,
		'circle-opacity': 0.3,
		'circle-radius': ['step', ['get', 'point_count'], 22, 50, 27, 500, 33],
	},
	cluster: {
		'circle-color': accent,
		'circle-opacity': ['step', ['get', 'point_count'], 0.65, 50, 0.78, 500, 0.9],
		'circle-radius': ['step', ['get', 'point_count'], 16, 50, 20, 500, 25],
	},
	highlight: {
		'circle-color': 'rgba(0, 0, 0, 0)',
		'circle-radius': 20,
		'circle-stroke-width': 3,
		'circle-stroke-color': accentBright,
	},
});

const CLUSTERS = ['has', 'point_count'];
const IS_CLIENT = ['==', ['get', 'type'], 1];
const MARKERS = ['!', CLUSTERS];
const PENDING_DISCS = ['all', MARKERS, ['!=', ['get', 'color'], '']];

// MapLibre Native's own point_count_abbreviated prints fractions such as "40.877000k", so the abbreviation is built here: 999, 1.2K, 41K, 1.5M.
const COUNT = ['get', 'point_count'];
const tenths = divisor => ['/', ['round', ['/', COUNT, divisor / 10]], 10];
const CLUSTER_COUNT_LABEL = ['case',
	['>=', COUNT, 1000000], ['concat', ['to-string', tenths(1000000)], 'M'],
	['>=', COUNT, 10000], ['concat', ['to-string', ['round', ['/', COUNT, 1000]]], 'K'],
	['>=', COUNT, 1000], ['concat', ['to-string', tenths(1000)], 'K'],
	['to-string', COUNT],
];

const CLUSTER_LABEL_LAYOUT = {
	'text-field': CLUSTER_COUNT_LABEL,
	'text-font': ['Noto Sans Bold'],
	'text-size': 13,
	'text-allow-overlap': true,
};

const PENDING_DISC_PAINT = {
	'circle-color': ['get', 'color'],
	'circle-radius': CLIENT_CIRCLE_DP / 2,
};

// A marker is one symbol (its image and, for a client with letters, the text on it).
const MARKER_LAYOUT = {
	'icon-image': ['get', 'icon'],
	'icon-size': ['case', IS_CLIENT, CLIENT_ICON_SIZE, 0.34],
	'icon-allow-overlap': true,
	'icon-ignore-placement': true,
	'text-field': ['get', 'label'],
	'text-font': ['Noto Sans Bold'],
	'text-size': CLIENT_LABEL_DP,
	'text-allow-overlap': true,
	'text-ignore-placement': true,
};

// With a sort key each marker is drawn whole before the next one; without it all images come first and all texts after them.
const SORTED_MARKER_LAYOUT = { ...MARKER_LAYOUT, 'symbol-sort-key': ['get', 'order'] };

const WHITE = { 'text-color': '#fff' };

// scope: unique per loaded style and clustering zoom, so a freshly mounted copy never shares source or layer ids with the previous one (the native side would drop them together).
export const NodeLayer = memo(({ scope, nodes, selected, clusteringZoom, sourceRef, onPress }) => {
	const theme = useTheme();
	const sortedZoom = Math.max(clusteringZoom, MIN_SORTED_ZOOM);
	const data = useMemo(() => ({ type: 'FeatureCollection', features: nodes.map(toFeature) }), [nodes]);
	const paints = useMemo(() => createThemedPaints(theme), [theme]);
	const highlight = useMemo(() => ({ type: 'FeatureCollection', features: selected ? [toFeature(selected)] : [] }), [selected]);

	return (
		<>
			<GeoJSONSource id={`nodes-${scope}`} ref={sourceRef} data={data} cluster clusterRadius={50} clusterMaxZoom={clusteringZoom - 1} onPress={onPress}>
				<Layer id={`node-clusters-halo-${scope}`} type="circle" filter={CLUSTERS} paint={paints.clusterHalo} />
				<Layer id={`node-clusters-${scope}`} type="circle" filter={CLUSTERS} paint={paints.cluster} />
				<Layer id={`node-cluster-count-${scope}`} type="symbol" filter={CLUSTERS} layout={CLUSTER_LABEL_LAYOUT} paint={WHITE} />
				<Layer id={`node-pending-discs-${scope}`} type="circle" filter={PENDING_DISCS} paint={PENDING_DISC_PAINT} />
				<Layer id={`node-markers-${scope}`} type="symbol" filter={MARKERS} maxzoom={sortedZoom} layout={MARKER_LAYOUT} paint={WHITE} />
				<Layer id={`node-markers-sorted-${scope}`} type="symbol" filter={MARKERS} minzoom={sortedZoom} layout={SORTED_MARKER_LAYOUT} paint={WHITE} />
			</GeoJSONSource>
			<GeoJSONSource id={`node-selected-${scope}`} data={highlight}>
				<Layer id={`node-selected-ring-${scope}`} type="circle" paint={paints.highlight} />
			</GeoJSONSource>
		</>
	);
});
