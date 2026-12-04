import { memo, useMemo } from 'react';
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { CLUSTER_TIERS } from '@meshcore-map/core/clusters';
import { useTheme } from '../state/ThemeContext';
import { toFeature } from '../data/nodeFeatures';
import { colors } from '../theme';
import { CLIENT_CIRCLE_DP, CLIENT_ICON_SIZE, CLIENT_LABEL_DP } from './clientGlyphs';

// Where markers may lie on top of each other (nothing clusters them any more) they are drawn one after another, which costs a draw call or two each,
// so never further out than this.
const MIN_SORTED_ZOOM = 11;

// A value of the cluster's size, picked by its count.
const byTier = value => ['step', ['get', 'point_count'], value(CLUSTER_TIERS[0]), ...CLUSTER_TIERS.slice(1).flatMap(tier => [tier.min, value(tier)])];

const createCirclePaint = accent => ({
	'circle-color': accent,
	'circle-radius': byTier(tier => tier.size / 2),
});

const createRingPaint = color => ({
	'circle-color': 'rgba(0, 0, 0, 0)',
	'circle-radius': 20,
	'circle-stroke-width': 3,
	'circle-stroke-color': color,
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
	'text-size': byTier(tier => tier.fontSize),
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

const MARKER_TEXT_PAINT = { 'text-color': colors.onAccent };

// The source serializes all of its data whenever it renders, and its layers are new elements each time, so this component must render only when the
// nodes or their look change: whatever follows a tap belongs elsewhere.
const NodeSource = memo(({ scope, nodes, clusteringZoom, sourceRef, onPress }) => {
	const { accentDark } = useTheme();
	const sortedZoom = Math.max(clusteringZoom, MIN_SORTED_ZOOM);
	const data = useMemo(() => ({ type: 'FeatureCollection', features: nodes.map(toFeature) }), [nodes]);
	const circlePaint = useMemo(() => createCirclePaint(accentDark), [accentDark]);

	return (
		<GeoJSONSource id={`nodes-${scope}`} ref={sourceRef} data={data} cluster clusterRadius={50} clusterMaxZoom={clusteringZoom - 1} onPress={onPress}>
			<Layer id={`node-clusters-${scope}`} type="circle" filter={CLUSTERS} paint={circlePaint} />
			<Layer id={`node-cluster-count-${scope}`} type="symbol" filter={CLUSTERS} layout={CLUSTER_LABEL_LAYOUT} paint={MARKER_TEXT_PAINT} />
			<Layer id={`node-pending-discs-${scope}`} type="circle" filter={PENDING_DISCS} paint={PENDING_DISC_PAINT} />
			<Layer id={`node-markers-${scope}`} type="symbol" filter={MARKERS} maxzoom={sortedZoom} layout={MARKER_LAYOUT} paint={MARKER_TEXT_PAINT} />
			<Layer id={`node-markers-sorted-${scope}`} type="symbol" filter={MARKERS} minzoom={sortedZoom} layout={SORTED_MARKER_LAYOUT} paint={MARKER_TEXT_PAINT} />
		</GeoJSONSource>
	);
});

const SelectionRing = memo(({ scope, node }) => {
	const { accentBright } = useTheme();
	const data = useMemo(() => ({ type: 'FeatureCollection', features: node ? [toFeature(node)] : [] }), [node]);
	const paint = useMemo(() => createRingPaint(accentBright), [accentBright]);

	return (
		<GeoJSONSource id={`node-selected-${scope}`} data={data}>
			<Layer id={`node-selected-ring-${scope}`} type="circle" paint={paint} />
		</GeoJSONSource>
	);
});

// scope: unique per loaded style and clustering zoom, so a freshly mounted copy never shares source or layer ids with the previous one (the native side would drop them together).
export const NodeLayer = ({ scope, nodes, selected, clusteringZoom, sourceRef, onPress }) => (
	<>
		<NodeSource scope={scope} nodes={nodes} clusteringZoom={clusteringZoom} sourceRef={sourceRef} onPress={onPress} />
		<SelectionRing scope={scope} node={selected} />
	</>
);
