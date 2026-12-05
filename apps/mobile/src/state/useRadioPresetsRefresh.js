import { useEffect } from 'react';
import { AppState } from 'react-native';
import { PRESETS_CHECK_INTERVAL_MS, PRESETS_MAX_AGE_MS, PRESETS_RESUME_MAX_AGE_MS, PRESETS_RETRY_AFTER_MS } from '@meshcore-map/core/radio-presets';
import { refreshRadioPresets, refreshRadioPresetsIfOlder } from '../data/radioPresets';
import { useOnResume } from './useOnResume';

// Keeps the saved presets fresh while there is a network, so they are on the device before they are needed without one: fetched at every launch,
// on return to the app and, while it stays open, as they age.
export const useRadioPresetsRefresh = () => {
	useEffect(() => {
		void refreshRadioPresets();

		const timer = setInterval(() => {
			if (AppState.currentState === 'active') void refreshRadioPresetsIfOlder(PRESETS_MAX_AGE_MS, { retryAfterMs: PRESETS_RETRY_AFTER_MS });
		}, PRESETS_CHECK_INTERVAL_MS);

		return () => clearInterval(timer);
	}, []);

	useOnResume(() => void refreshRadioPresetsIfOlder(PRESETS_RESUME_MAX_AGE_MS));
};
