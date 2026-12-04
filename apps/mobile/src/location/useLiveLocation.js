import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { followedLocation, isWorthSaving } from '@meshcore-map/core/home-location';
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
	// The place the user last set; the saves made while following do not replace it. A new one outdates the last fix and starts following again.
	const [chosen, setChosen] = useState(saved);

	if (saved !== chosen && !saved?.followed) {
		setChosen(saved);
		setLive(null);
	}

	useEffect(() => {
		const subscription = AppState.addEventListener('change', setAppState);

		return () => subscription.remove();
	}, []);

	// The last fix stays through a stay in the background, so the marker does not jump back to the saved position.
	const follow = useEffectEvent(fix => {
		if (saved?.source !== 'gps') return;

		setLive(fix);
		if (isWorthSaving(saved, fix)) update({ location: followedLocation(fix) });
	});

	useEffect(() => {
		if (!following || !active) return undefined;

		let canceled = false;
		let subscription = null;
		watchDevice(fix => !canceled && follow(fix))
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
	}, [following, active, chosen]);

	// Keep the position object stable so unrelated renders do not rebuild the marker layer.
	const position = useMemo(() => following && live ? { ...live, source: 'gps', live: true } : saved, [following, live, saved]);

	return { position, unavailable: following && unavailable };
};
