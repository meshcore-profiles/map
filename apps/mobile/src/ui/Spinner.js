import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

const TURN_MS = 800;
const STROKE = 3;
const VIEW = 24;
const RADIUS = (VIEW - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
// The share of the ring the moving arc covers.
const ARC = 0.3;

const useReduceMotion = () => {
	const [reduce, setReduce] = useState(false);

	useEffect(() => {
		AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(err => console.warn('Motion preference unknown:', err.message));
		const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);

		return () => subscription.remove();
	}, []);

	return reduce;
};

// The loading ring. Drawn by the app, because Android's ActivityIndicator freezes when the "animator duration scale" is off (a common speed tweak),
// which makes a running download look stuck. It still holds still for those who ask the system to reduce motion.
export const Spinner = ({ size = 20, color }) => {
	const turn = useRef(new Animated.Value(0)).current;
	const reduceMotion = useReduceMotion();

	useEffect(() => {
		if (reduceMotion) return undefined;

		const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: TURN_MS, easing: Easing.linear, useNativeDriver: true }));
		loop.start();

		return () => {
			loop.stop();
			turn.setValue(0);
		};
	}, [reduceMotion, turn]);

	return (
		<Animated.View style={{ width: size, height: size, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} accessibilityRole="progressbar">
			<Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`} fill="none" stroke={color} strokeWidth={STROKE}>
				<Circle cx={VIEW / 2} cy={VIEW / 2} r={RADIUS} strokeOpacity={0.25} />
				<Circle cx={VIEW / 2} cy={VIEW / 2} r={RADIUS} strokeDasharray={`${CIRCUMFERENCE * ARC} ${CIRCUMFERENCE}`} strokeLinecap="round" />
			</Svg>
		</Animated.View>
	);
};
