import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, spacing } from '../theme';

const OPACITY = 0.75;
// How far the shade of the status bar reaches into the map, so the bar blends into it.
const TOP_FADE = spacing.md;

const styles = StyleSheet.create({
	shade: { position: 'absolute', left: 0, right: 0 },
	top: { top: 0 },
	bottom: { bottom: 0 },
});

// Strongest at the screen edge, where the white icons of the system bar are. fade extends it past the bar into the map.
const Shade = ({ edge, inset, fade = 0 }) => {
	const height = inset + fade;
	const id = `shade-${edge}`;
	const from = edge === 'top' ? 0 : 1;
	// react-native-svg clones every child of a gradient, so the stops are listed without empty entries.
	const stops = fade
		? [[0, OPACITY], [inset / height, OPACITY * 0.8], [1, 0]]
		: [[0, OPACITY], [1, OPACITY * 0.5]];

	return (
		<View pointerEvents="none" style={[styles.shade, styles[edge], { height }]}>
			<Svg width="100%" height={height}>
				<Defs>
					<LinearGradient id={id} x1="0" y1={from} x2="0" y2={1 - from}>
						{stops.map(([offset, opacity]) => <Stop key={offset} offset={offset} stopColor={colors.bg} stopOpacity={opacity} />)}
					</LinearGradient>
				</Defs>
				<Rect width="100%" height={height} fill={`url(#${id})`} />
			</Svg>
		</View>
	);
};

// Darkens the map behind the status and navigation bars: their icons are white, which a light map would swallow.
export const SystemBarShade = memo(() => {
	const insets = useSafeAreaInsets();

	return (
		<>
			<Shade edge="top" inset={insets.top} fade={TOP_FADE} />
			<Shade edge="bottom" inset={insets.bottom} />
		</>
	);
});
