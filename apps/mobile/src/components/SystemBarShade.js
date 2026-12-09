import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, spacing } from '../theme';

// How far the shade reaches into the map past the system bar. What stands on the map above the bar (the credits, the buttons) starts at this height, so
// the shade never darkens part of it.
export const SHADE_FADE = spacing.md;
const OPACITY = 0.75;

const styles = StyleSheet.create({
	shade: { position: 'absolute', left: 0, right: 0 },
	top: { top: 0 },
	bottom: { bottom: 0 },
});

const Shade = ({ edge, inset }) => {
	const height = inset + SHADE_FADE;
	const id = `shade-${edge}`;
	// Strongest at the screen edge, where the white icons of the system bar are.
	const from = edge === 'top' ? 0 : 1;

	return (
		<View pointerEvents="none" style={[styles.shade, styles[edge], { height }]}>
			<Svg width="100%" height={height}>
				<Defs>
					<LinearGradient id={id} x1="0" y1={from} x2="0" y2={1 - from}>
						<Stop offset="0" stopColor={colors.bg} stopOpacity={OPACITY} />
						<Stop offset={inset / height} stopColor={colors.bg} stopOpacity={OPACITY * 0.8} />
						<Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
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
			<Shade edge="top" inset={insets.top} />
			<Shade edge="bottom" inset={insets.bottom} />
		</>
	);
});
