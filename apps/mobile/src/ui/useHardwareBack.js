import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

// While active, the Android back button calls onBack instead of leaving the app.
export const useHardwareBack = (active, onBack) => {
	const onBackRef = useRef(onBack);
	onBackRef.current = onBack;

	useEffect(() => {
		if (!active) return undefined;

		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			onBackRef.current();
			return true;
		});

		return () => subscription.remove();
	}, [active]);
};
