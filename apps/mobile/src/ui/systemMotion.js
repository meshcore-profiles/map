import { AccessibilityInfo } from 'react-native';
import { setMotionScale } from '@mobile/ui/motion';
import SystemBars from '../../modules/system-bars';

setMotionScale(SystemBars?.getAnimationScale?.() ?? 0);

export const observeMotion = () => {
	if (SystemBars?.getAnimationScale) {
		const subscription = SystemBars.addListener('onAnimationScaleChanged', event => setMotionScale(event.scale));
		setMotionScale(SystemBars.getAnimationScale());
		return () => subscription.remove();
	}

	const apply = reduced => setMotionScale(reduced ? 0 : 1);
	const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', apply);
	AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(err => console.warn('Motion preference unknown:', err.message));
	return () => subscription.remove();
};
