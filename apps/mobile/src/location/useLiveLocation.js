import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { isWorthSaving } from '@meshcore-map/core/home-location';
import { useSettings } from '../state/SettingsContext';
import { watchDevice } from './device';

// Use live updates in the foreground when following the device and fall back to the saved location.
// unavailable indicates that the app could not start location updates.
export const useLiveLocation = () => {
	const { settings, update } = useSettings();
	const saved = settings.location;
	const following = saved?.source === 'gps';
	const [appState, setAppState] = useState(AppState.currentState);
	const [live, setLive] = useState(null);
	const [unavailable, setUnavailable] = useState(false);
	const active = appState !== 'background';
	// If following failed, retry after the user saves a new location.
	const retryOn = unavailable ? saved : null;

	useEffect(() => {
		const subscription = AppState.addEventListener('change', setAppState);

		return () => subscription.remove();
	}, []);

	useEffect(() => {
		if (!following || !active) return undefined;

		let canceled = false;
		let subscription = null;
		watchDevice(position => !canceled && setLive(position))
			.then(result => {
				if (canceled) {
					result?.remove();
					return;
				}

				subscription = result;
				setUnavailable(!result);
			})
			.catch(err => {
				console.warn('Location not followed:', err.message);
				if (!canceled) setUnavailable(true);
			});

		return () => {
			canceled = true;
			subscription?.remove();
		};
	}, [following, active, retryOn]);

	// The last fix stays through a stay in the background, so the marker does not jump back to the saved position; it goes when following ends.
	useEffect(() => () => setLive(null), [following]);

	useEffect(() => {
		if (following && live && isWorthSaving(saved, live)) update({ location: { ...live, source: 'gps' } });
	}, [following, live, saved, update]);

	// Keep the position object stable so unrelated renders do not rebuild the marker layer.
	const position = useMemo(() => following && live ? { ...live, source: 'gps', live: true } : saved, [following, live, saved]);

	return { position, unavailable: following && unavailable };
};
