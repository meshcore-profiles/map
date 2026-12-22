import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { createDebouncedSave } from './debouncedSave';

// save is taken once, so it must be a module-level function that handles its own errors.
export const useDebouncedSave = (save, delayMs) => {
	const [{ schedule, flush }] = useState(() => createDebouncedSave(save, delayMs));

	useEffect(() => {
		// Timers stand still in the background, where the system may end the process, so a waiting change is saved on the way out.
		const subscription = AppState.addEventListener('change', state => {
			if (state !== 'active') flush();
		});

		return () => {
			subscription.remove();
			flush();
		};
	}, [flush]);

	return schedule;
};
