import { memo, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { discColor, discHue } from '@meshcore-map/core/client-discs';
import { CLIENT_ICON, clientIconFontSize } from '@meshcore-map/core/node-utils';
import { readGlyphBatches, writeGlyphBatch } from '../data/glyphCache';
import { glyphImageName, splitClientLabel } from '../data/nodeFeatures';

// Client labels the map font cannot draw (data/nodeFeatures.js) are rasterized here together with their disc, once per label and disc color: a marker
// has to be one image or one symbol, or its label shows through a marker lying on top of it.
const VIEW_SIZE = 96;
// The size of the disc images (scripts/generate-badges.mjs) too.
const IMAGE_SIZE = 96;
// The client disc on the map and the text on it keep the proportions of the website marker (CLIENT_ICON), so the label looks the same relative to the disc on both.
export const CLIENT_CIRCLE_DP = 26;
export const CLIENT_LABEL_DP = CLIENT_CIRCLE_DP * CLIENT_ICON.fontSize / CLIENT_ICON.size;
const BATCH_SIZE = 24;
const SETTLE_MS = 60;

// The scale that shows a disc image CLIENT_CIRCLE_DP wide.
export const CLIENT_ICON_SIZE = CLIENT_CIRCLE_DP / IMAGE_SIZE;

// Images already tried; a failed one is not retried.
const attempted = new Set();
// The rasterized images, one immutable object per batch. The map gets each batch once, instead of every image again whenever a few new ones are ready.
let batches = [];
let batchCount = 0;
const listeners = new Set();

const addBatches = added => {
	batches = [...batches, ...added.map(images => ({ id: ++batchCount, images }))];
	listeners.forEach(listener => listener());
};

const subscribe = listener => {
	listeners.add(listener);

	return () => listeners.delete(listener);
};

export const useGlyphBatches = () => useSyncExternalStore(subscribe, () => batches);

// The markers drawn in earlier launches, read once.
let restoring = null;
const restore = () => restoring ??= readGlyphBatches()
	.then(saved => {
		for (const images of saved) Object.keys(images).forEach(name => attempted.add(name));
		if (saved.length) addBatches(saved);
	})
	.catch(err => console.warn('Saved markers unknown:', err.message));

const styles = StyleSheet.create({
	offscreen: { position: 'absolute', left: -VIEW_SIZE * 2, top: 0, width: VIEW_SIZE, opacity: 0 },
});

// Resolves with a PNG data URI, or null when the SVG cannot be drawn.
const toDataUri = svg => new Promise(resolve => {
	if (!svg) return resolve(null);

	try {
		svg.toDataURL(base64 => resolve(base64 ? `data:image/png;base64,${base64}` : null), { width: IMAGE_SIZE, height: IMAGE_SIZE });
	} catch {
		resolve(null);
	}
});

// markers: [{ name, glyph, hue }].
const Rasterizer = ({ markers, onDone }) => {
	const refs = useRef(new Map());

	useEffect(() => {
		const timer = setTimeout(async () => {
			const rendered = await Promise.all(markers.map(async ({ name }) => [name, await toDataUri(refs.current.get(name))]));
			const images = Object.fromEntries(rendered.filter(([, uri]) => uri));

			for (const { name } of markers) attempted.add(name);
			if (Object.keys(images).length) {
				addBatches([images]);
				writeGlyphBatch(images).catch(err => console.warn('Markers not saved:', err.message));
			}
			onDone();
		}, SETTLE_MS);

		return () => clearTimeout(timer);
	}, [markers, onDone]);

	const center = CLIENT_ICON.size / 2;

	return (
		<View style={styles.offscreen} pointerEvents="none">
			{markers.map(({ name, glyph, hue }) => (
				<Svg key={name} ref={svg => svg ? refs.current.set(name, svg) : refs.current.delete(name)} width={VIEW_SIZE} height={VIEW_SIZE} viewBox={`0 0 ${CLIENT_ICON.size} ${CLIENT_ICON.size}`}>
					<Circle cx={center} cy={center} r={center} fill={discColor(hue)} />
					<SvgText x={center} y={center + clientIconFontSize(glyph) * 0.35} fill="#fff" fontSize={clientIconFontSize(glyph)} fontWeight="bold" textAnchor="middle">{glyph}</SvgText>
				</Svg>
			))}
		</View>
	);
};

// Rasterizes the client markers whose labels the map font cannot draw (emoji and the like) as SVG (like the site's client markers), a few at a time.
// A component of its own: every batch renders it again, and nothing else but the map images (useGlyphBatches).
export const ClientGlyphRasterizer = memo(({ nodes }) => {
	const [version, bump] = useReducer(count => count + 1, 0);
	const [restored, setRestored] = useState(false);

	useEffect(() => {
		let canceled = false;
		void restore().then(() => !canceled && setRestored(true));

		return () => {
			canceled = true;
		};
	}, []);

	const wanted = useMemo(() => {
		const markers = new Map();
		for (const node of nodes) {
			if (node.type !== 1) continue;

			const { glyph } = splitClientLabel(node);
			if (!glyph) continue;

			const hue = discHue(node.adv_name);
			const name = glyphImageName(glyph, hue);
			markers.set(name, { name, glyph, hue });
		}

		return [...markers.values()];
	}, [nodes]);

	const pending = useMemo(() => restored ? wanted.filter(({ name }) => !attempted.has(name)).slice(0, BATCH_SIZE) : [], [wanted, restored, version]);

	return pending.length > 0 ? <Rasterizer key={pending[0].name} markers={pending} onDone={bump} /> : null;
});
