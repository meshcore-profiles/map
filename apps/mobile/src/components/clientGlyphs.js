import { useEffect, useMemo, useReducer, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Text as SvgText } from 'react-native-svg';
import { CLIENT_ICON, clientIconFontSize, getNameIconLabel } from '@meshcore-map/core/node-utils';

// Letters the map's glyph font covers, drawn by the map itself. Anything else (emoji, symbols, other scripts) is rasterized once per label below.
const TEXT_LABEL = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]+$/u;

const VIEW_SIZE = 96;
const IMAGE_SIZE = 192;
// The client disc on the map and the text on it keep the proportions of the website marker (CLIENT_ICON), so the label looks the same relative to the disc on both.
export const CLIENT_CIRCLE_DP = 26;
export const CLIENT_LABEL_DP = CLIENT_CIRCLE_DP * CLIENT_ICON.fontSize / CLIENT_ICON.size;
const BATCH_SIZE = 12;
const SETTLE_MS = 60;

// Image scale that makes the rasterized disc the same size as the client circle layer (26 dp).
export const GLYPH_ICON_SIZE = CLIENT_CIRCLE_DP / IMAGE_SIZE;

// Labels already tried; a failed one is not retried.
const attempted = new Set();
// The rasterized images, one immutable object per batch. The map gets each batch once, instead of every image again whenever a few new ones are ready.
let batches = [];
let batchCount = 0;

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

export const glyphImageName = glyph => `glyph-${Array.from(glyph, char => char.codePointAt(0).toString(16)).join('-')}`;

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

const Rasterizer = ({ glyphs, onDone }) => {
	const refs = useRef(new Map());

	useEffect(() => {
		const timer = setTimeout(async () => {
			const rendered = await Promise.all(glyphs.map(async glyph => [glyphImageName(glyph), await toDataUri(refs.current.get(glyph))]));
			const images = Object.fromEntries(rendered.filter(([, uri]) => uri));

			for (const glyph of glyphs) attempted.add(glyph);
			if (Object.keys(images).length) batches = [...batches, { id: ++batchCount, images }];
			onDone();
		}, SETTLE_MS);

		return () => clearTimeout(timer);
	}, [glyphs, onDone]);

	const center = CLIENT_ICON.size / 2;

	return (
		<View style={styles.offscreen} pointerEvents="none">
			{glyphs.map(glyph => (
				<Svg key={glyph} ref={svg => svg ? refs.current.set(glyph, svg) : refs.current.delete(glyph)} width={VIEW_SIZE} height={VIEW_SIZE} viewBox={`0 0 ${CLIENT_ICON.size} ${CLIENT_ICON.size}`}>
					<SvgText x={center} y={center + clientIconFontSize(glyph) * 0.35} fill="#fff" fontSize={clientIconFontSize(glyph)} fontWeight="bold" textAnchor="middle">{glyph}</SvgText>
				</Svg>
			))}
		</View>
	);
};

// Rasterizes the labels the map font cannot draw (emoji and the like) as an SVG text (like the site's client markers), a few at a time.
export const useClientGlyphs = nodes => {
	const [version, bump] = useReducer(count => count + 1, 0);

	const wanted = useMemo(() => {
		const set = new Set();
		for (const node of nodes) {
			if (node.type === 1) {
				const { glyph } = splitClientLabel(node);
				if (glyph) set.add(glyph);
			}
		}

		return [...set];
	}, [nodes]);

	const pending = useMemo(() => wanted.filter(glyph => !attempted.has(glyph)).slice(0, BATCH_SIZE), [wanted, version]);

	return { batches, rasterizer: pending.length > 0 ? <Rasterizer key={pending.join('')} glyphs={pending} onDone={bump} /> : null };
};
