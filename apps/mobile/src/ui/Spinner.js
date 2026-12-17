import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useMotionScale } from './motion';

const TURN_MS = 800;
const STROKE = 3;
const VIEW = 24;
const RADIUS = (VIEW - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ARC = 0.3;

// The loading ring. Like every animation of the app, it holds still when the system has animations off (see motion.js).
export const Spinner = ({ size = 20, color }) => {
	const turn = useRef(new Animated.Value(0)).current;
	const scale = useMotionScale();

	useEffect(() => {
		if (!scale) return undefined;

		const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: Math.round(TURN_MS * scale), easing: Easing.linear, useNativeDriver: true }));
		loop.start();

		return () => {
			loop.stop();
			turn.setValue(0);
		};
	}, [scale, turn]);

	return (
		<Animated.View style={{ width: size, height: size, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} accessibilityRole="progressbar">
			<Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`} fill="none" stroke={color} strokeWidth={STROKE}>
				<Circle cx={VIEW / 2} cy={VIEW / 2} r={RADIUS} strokeOpacity={0.25} />
				<Circle cx={VIEW / 2} cy={VIEW / 2} r={RADIUS} strokeDasharray={`${CIRCUMFERENCE * ARC} ${CIRCUMFERENCE}`} strokeLinecap="round" />
			</Svg>
		</Animated.View>
	);
};
