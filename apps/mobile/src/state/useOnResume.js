import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';

export const useOnResume = onResume => {
	const resume = useEffectEvent(onResume);

	useEffect(() => {
		const subscription = AppState.addEventListener('change', state => {
			if (state === 'active') resume();
		});

		return () => subscription.remove();
	}, []);
};
