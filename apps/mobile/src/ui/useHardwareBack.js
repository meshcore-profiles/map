import { useEffect, useEffectEvent } from 'react';
import { BackHandler } from 'react-native';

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
