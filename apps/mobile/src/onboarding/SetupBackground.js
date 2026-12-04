import { createContext, memo } from 'react';
import { StyleSheet } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import Svg, { Circle, Defs, Line, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../state/ThemeContext';
import { colors } from '../theme';

// Each link is a pair of indices into NODES.
const NODES = [[8, 18], [34, 8], [62, 24], [92, 12], [20, 46], [80, 50], [96, 78], [4, 92], [28, 120], [88, 118], [12, 160], [52, 178], [94, 164]];
const LINKS = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 5], [3, 5], [5, 6], [4, 7], [7, 8], [6, 9], [8, 10], [8, 11], [9, 11], [9, 12], [10, 11]];

const styles = StyleSheet.create({
	root: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg },
});

// Cards use this ref to blur the backdrop. Map steps provide null.
export const BackdropContext = createContext(null);

export const SetupBackground = memo(({ targetRef }) => {
	const { accent, accentBright } = useTheme();

	return (
		// On Android, BlurView samples the contents of its target.
		<BlurTargetView ref={targetRef} style={styles.root} pointerEvents="none">
			<Svg width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="xMidYMid slice">
				<Defs>
					<RadialGradient id="setup-glow" cx="50" cy="40" r="110" gradientUnits="userSpaceOnUse">
						<Stop offset="0" stopColor={accent} stopOpacity="0.32" />
						<Stop offset="1" stopColor={accent} stopOpacity="0" />
					</RadialGradient>
					{/* Fades the network out behind the footer buttons. */}
					<LinearGradient id="setup-fade" x1="0" y1="0" x2="0" y2="1">
						<Stop offset="0" stopColor={colors.bg} stopOpacity="0" />
						<Stop offset="0.6" stopColor={colors.bg} stopOpacity="1" />
					</LinearGradient>
				</Defs>
				{/* Draw the background inside the blur target so the cards pick up its color. */}
				<Rect x="0" y="0" width="100" height="200" fill={colors.bg} />
				<Rect x="0" y="0" width="100" height="200" fill="url(#setup-glow)" />
				{LINKS.map(([from, to]) => <Line key={`${from}-${to}`} x1={NODES[from][0]} y1={NODES[from][1]} x2={NODES[to][0]} y2={NODES[to][1]} stroke={accentBright} strokeOpacity={0.18} strokeWidth={0.5} />)}
				{NODES.map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={2} fill={accentBright} fillOpacity={0.35} />)}
				<Rect x="0" y="130" width="100" height="70" fill="url(#setup-fade)" />
			</Svg>
		</BlurTargetView>
	);
});
