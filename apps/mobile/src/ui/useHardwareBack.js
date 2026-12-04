import { useEffect, useEffectEvent } from 'react';
import { BackHandler } from 'react-native';

// While active, the Android back button calls onBack instead of leaving the app.
export const useHardwareBack = (active, onBack) => {
	const back = useEffectEvent(onBack);

	useEffect(() => {
		if (!active) return undefined;

		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			back();
			return true;
		});

		return () => subscription.remove();
	}, [active]);
};
