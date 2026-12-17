import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, useWindowDimensions } from 'react-native';
import { haptics } from './haptics';
import { animate } from './motion';

const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 0.8;
const TAP_SLOP = 4;
const RESIZE_DURATION = 240;
const ENTER = { toValue: 0, duration: 280, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true };
const EXIT = { toValue: 1, duration: 190, easing: Easing.bezier(0.4, 0, 1, 1), useNativeDriver: true };
// How far ahead (ms) the release velocity is projected when picking the snap height, so a quick flick is enough to change it.
const VELOCITY_PROJECTION = 150;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// animateOut: slide out when `visible` turns false (the docked sheet is closed by its parent too, e.g. a tap on the map); onExited then fires once it is off-screen.
// snaps (ascending heights, optional): the handle also resizes the sheet. `maxHeight` follows the finger and settles on the nearest snap, a tap on the handle
// goes to the next one (and wraps around). The lowest snap can be dragged further down to dismiss the sheet unless dismissable is false (the tool panel
// only collapses). Without snaps the sheet is just dismissed by swiping down.
export const useSheetMotion = ({ visible, onClose, animateOut = false, onExited, snaps, initialSnap = 0, dismissable = true }) => {
	const { height } = useWindowDimensions();
	const hidden = useRef(new Animated.Value(1)).current;
	const distance = useRef(new Animated.Value(height)).current;
	const translateY = useMemo(() => Animated.multiply(hidden, distance), [hidden, distance]);
	const maxHeight = useRef(new Animated.Value(snaps?.[initialSnap] ?? 0)).current;
	const closing = useRef(false);
	const shown = useRef(false);
	const snapIndex = useRef(initialSnap);
	const startHeight = useRef(0);
	const onCloseRef = useRef(onClose);
	const onExitedRef = useRef(onExited);
	const sheetHeightRef = useRef(height);
	const snapsRef = useRef(snaps);
	const dismissableRef = useRef(dismissable);
	const initialSnapRef = useRef(initialSnap);
	onCloseRef.current = onClose;
	onExitedRef.current = onExited;
	snapsRef.current = snaps;
	dismissableRef.current = dismissable;
	initialSnapRef.current = initialSnap;

	const onLayout = useCallback(({ nativeEvent }) => {
		const measured = nativeEvent.layout.height;
		if (measured > 0 && measured !== sheetHeightRef.current) {
			sheetHeightRef.current = measured;
			distance.setValue(measured);
		}
	}, [distance]);

	// The caller builds a new array on each render; the effects depend on its content.
	const snapsKey = snaps ? snaps.join(',') : '';

	// A new window size (rotation) re-applies the current snap at once.
	useEffect(() => {
		if (snapsRef.current) maxHeight.setValue(snapsRef.current[snapIndex.current]);
	}, [snapsKey, maxHeight]);

	useEffect(() => {
		if (visible) {
			shown.current = true;
			closing.current = false;
			snapIndex.current = initialSnapRef.current;
			if (snapsRef.current) maxHeight.setValue(snapsRef.current[snapIndex.current]);
			animate(hidden, ENTER);
			return;
		}

		if (animateOut && shown.current) {
			shown.current = false;
			closing.current = true;
			animate(hidden, EXIT, () => onExitedRef.current?.());
			return;
		}

		shown.current = false;
		hidden.setValue(1);
	}, [visible, animateOut, hidden, maxHeight]);

	const close = useCallback(() => {
		if (closing.current) return;

		closing.current = true;
		if (animateOut) onCloseRef.current?.();
		else animate(hidden, EXIT, () => onCloseRef.current?.());
	}, [animateOut, hidden]);

	// maxHeight is a layout property, so it cannot use the native driver; that is fine for a short transition.
	const settle = useCallback(index => {
		snapIndex.current = index;
		animate(maxHeight, { toValue: snapsRef.current[index], duration: RESIZE_DURATION, easing: Easing.out(Easing.cubic), useNativeDriver: false });
	}, [maxHeight]);

	const panHandlers = useMemo(() => {
		const snapBack = () => animate(hidden, { toValue: 0, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true });

		const settleWithFeedback = index => {
			if (index !== snapIndex.current) haptics.select();
			settle(index);
		};

		const nearestSnap = target => snapsRef.current.reduce((best, value, index) => (Math.abs(value - target) < Math.abs(snapsRef.current[best] - target) ? index : best), 0);

		return PanResponder.create({
			onStartShouldSetPanResponder: () => true,
			onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > TAP_SLOP && Math.abs(g.dy) > Math.abs(g.dx),
			onPanResponderTerminationRequest: () => false,
			onPanResponderGrant: () => {
				startHeight.current = snapsRef.current?.[snapIndex.current] ?? 0;
				maxHeight.stopAnimation(value => {
					startHeight.current = value;
				});
			},
			onPanResponderMove: (_, g) => {
				if (closing.current) return;
				const list = snapsRef.current;
				if (!list) {
					hidden.setValue(clamp(g.dy / sheetHeightRef.current, 0, 1));
					return;
				}

				const lowest = list[0];
				if (g.dy > 0 && dismissableRef.current && startHeight.current <= lowest + 1) hidden.setValue(Math.min(1, g.dy / sheetHeightRef.current));
				else maxHeight.setValue(clamp(startHeight.current - g.dy, lowest, list[list.length - 1]));
			},
			onPanResponderRelease: (_, g) => {
				if (closing.current) return;
				const list = snapsRef.current;
				const dismiss = g.dy > DISMISS_DISTANCE || g.vy > DISMISS_VELOCITY;

				if (!list) {
					if (dismiss) close();
					else snapBack();
					return;
				}

				if (Math.abs(g.dy) < TAP_SLOP && Math.abs(g.dx) < TAP_SLOP) {
					settleWithFeedback((snapIndex.current + 1) % list.length);
					return;
				}

				if (dismissableRef.current && startHeight.current <= list[0] + 1 && dismiss) {
					close();
					return;
				}

				settleWithFeedback(nearestSnap(startHeight.current - g.dy - g.vy * VELOCITY_PROJECTION));
				snapBack();
			},
			onPanResponderTerminate: () => {
				if (closing.current) return;
				if (snapsRef.current) settle(snapIndex.current);
				snapBack();
			},
		}).panHandlers;
	}, [hidden, maxHeight, close, settle]);

	const backdropOpacity = useMemo(() => Animated.subtract(1, hidden), [hidden]);

	return { translateY, backdropOpacity, panHandlers, onLayout, close, maxHeight, snapTo: settle };
};
