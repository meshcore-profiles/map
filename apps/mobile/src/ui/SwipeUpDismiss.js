import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, StyleSheet } from 'react-native';
import { useI18n } from '../i18n';
import { haptics } from './haptics';

// A flick upwards, or a drag this far, dismisses; anything less springs back.
const DISMISS_DISTANCE = 36;
const DISMISS_VELOCITY = 0.5;
// Where a dismissed message ends up, and how far it travels before it is fully faded out.
const EXIT_OFFSET = -180;
const FADE_DISTANCE = 120;
const EXIT_MS = 180;
const ENTER_MS = 220;
const ENTER_OFFSET = -12;
// Share of a downward drag the message follows: it gives a little and resists, as Android notifications do.
const RESISTANCE = 0.15;
const TAP_SLOP = 4;

const styles = StyleSheet.create({
	root: { width: '100%', alignItems: 'center' },
});

// A message that slides in, follows the finger and is thrown away upwards, like a notification of Android.
// onDismissed runs once it is gone; onHold / onRelease tell when a finger rests on it and lets it stay.
// leaving: the caller wants it gone (its time is up), so it fades out and then reports onDismissed as well.
export const SwipeUpDismiss = ({ children, leaving, onDismissed, onHold, onRelease }) => {
	const { t } = useI18n();
	const shown = useRef(new Animated.Value(0)).current;
	const drag = useRef(new Animated.Value(0)).current;
	const gone = useRef(false);
	const callbacks = useRef({});
	callbacks.current = { onDismissed, onHold, onRelease };

	const exit = useMemo(() => (value, toValue) => {
		if (gone.current) return;

		gone.current = true;
		Animated.timing(value, { toValue, duration: EXIT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => callbacks.current.onDismissed());
	}, []);

	useEffect(() => {
		Animated.timing(shown, { toValue: 1, duration: ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
	}, [shown]);

	useEffect(() => {
		if (leaving) exit(shown, 0);
	}, [leaving, exit, shown]);

	const panHandlers = useMemo(() => {
		const springBack = () => {
			Animated.spring(drag, { toValue: 0, bounciness: 6, speed: 16, useNativeDriver: true }).start();
			callbacks.current.onRelease?.();
		};

		return PanResponder.create({
			onStartShouldSetPanResponder: () => true,
			// An upward drag that starts on a button of the message still moves it.
			onMoveShouldSetPanResponderCapture: (_, g) => g.dy < -TAP_SLOP && Math.abs(g.dy) > Math.abs(g.dx),
			onPanResponderTerminationRequest: () => false,
			onPanResponderGrant: () => {
				drag.stopAnimation();
				callbacks.current.onHold?.();
			},
			onPanResponderMove: (_, g) => {
				if (!gone.current) drag.setValue(g.dy < 0 ? g.dy : g.dy * RESISTANCE);
			},
			onPanResponderRelease: (_, g) => {
				if (g.dy < -DISMISS_DISTANCE || (g.dy < 0 && g.vy < -DISMISS_VELOCITY)) {
					haptics.select();
					exit(drag, EXIT_OFFSET);
				} else {
					springBack();
				}
			},
			onPanResponderTerminate: springBack,
		}).panHandlers;
	}, [drag, exit]);

	const translateY = Animated.add(shown.interpolate({ inputRange: [0, 1], outputRange: [ENTER_OFFSET, 0] }), drag);
	const opacity = Animated.multiply(shown, drag.interpolate({ inputRange: [-FADE_DISTANCE, 0], outputRange: [0, 1], extrapolate: 'clamp' }));

	return (
		<Animated.View
			{...panHandlers}
			style={[styles.root, { opacity, transform: [{ translateY }] }]}
			accessibilityActions={[{ name: 'dismiss', label: t('close') }]}
			onAccessibilityAction={event => {
				if (event.nativeEvent.actionName === 'dismiss') exit(shown, 0);
			}}
		>
			{children}
		</Animated.View>
	);
};
