import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

// Calls onResume whenever the app returns to the foreground.
export const useOnResume = onResume => {
	const callbackRef = useRef(onResume);
	callbackRef.current = onResume;

	useEffect(() => {
		const subscription = AppState.addEventListener('change', state => {
			if (state === 'active') callbackRef.current();
		});

		return () => subscription.remove();
	}, []);
};
