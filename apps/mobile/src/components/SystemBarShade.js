import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { animate } from '@mobile/ui/motion';
import SystemBars from '../../modules/system-bars';
import { colors, spacing } from '../theme';

const OPACITY = 0.75;
const TOP_FADE = spacing.md;
const refreshMapOverlay = () => SystemBars?.refreshMapOverlay?.();

const styles = StyleSheet.create({
	shade: { position: 'absolute', left: 0, right: 0 },
	top: { top: 0 },
	bottom: { bottom: 0 },
});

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

const NavigationShade = ({ inset }) => {
	const visible = inset > 0;
	const [height, setHeight] = useState(inset);
	const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
	if (visible && height !== inset) setHeight(inset);

	useEffect(() => {
		animate(opacity, { toValue: visible ? 1 : 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true });
		return () => opacity.stopAnimation();
	}, [visible, opacity]);

	return (
		<Animated.View pointerEvents="none" onLayout={refreshMapOverlay} style={[styles.shade, styles.bottom, { height: inset, opacity }]}>
			<Shade edge="bottom" inset={height} />
		</Animated.View>
	);
};

// Darkens the map behind the status and navigation bars: their icons are white, which a light map would swallow.
export const SystemBarShade = memo(() => {
	const insets = useSafeAreaInsets();

	return (
		<>
			<Shade edge="top" inset={insets.top} fade={TOP_FADE} />
			<NavigationShade inset={insets.bottom} />
		</>
	);
});
