import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import SystemBars from '../../modules/system-bars';

const listeners = new Set();
let scale = SystemBars?.getAnimationScale?.() ?? 0;

const update = next => {
	if (scale === next) return;
	scale = next;
	for (const listener of listeners) listener();
};

export const observeMotion = () => {
	if (SystemBars?.getAnimationScale) {
		const subscription = SystemBars.addListener('onAnimationScaleChanged', event => update(event.scale));
		update(SystemBars.getAnimationScale());
		return () => subscription.remove();
	}

	const apply = reduced => update(reduced ? 0 : 1);
	const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', apply);
	AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(err => console.warn('Motion preference unknown:', err.message));
	return () => subscription.remove();
};

const subscribe = listener => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

export const useMotionScale = () => useSyncExternalStore(subscribe, () => scale);
export const motionDuration = ms => Math.round(ms * scale);

export const animate = (value, config, onFinished) => {
	if (!scale) {
		value.setValue(config.toValue);
		onFinished?.();
		return;
	}

	Animated.timing(value, { ...config, duration: motionDuration(config.duration) }).start(({ finished }) => finished && onFinished?.());
};
