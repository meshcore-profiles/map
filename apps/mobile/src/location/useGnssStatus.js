import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import GnssStatus from '../../modules/gnss-status';

// The permission may be granted while a search is already shown, so it is asked about until it is there.
const RETRY_MS = 2000;

export const gnssAvailable = GnssStatus !== null;

// What the satellite receiver sees: { visible, used, systems, signal, gpsFix }, null until it reports. Listens only while active and in the foreground.
export const useGnssStatus = active => {
	const [status, setStatus] = useState(null);
	const [foreground, setForeground] = useState(AppState.currentState === 'active');

	useEffect(() => {
		const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'));

		return () => subscription.remove();
	}, []);

	useEffect(() => {
		if (!active || !foreground || !gnssAvailable) return undefined;

		let subscription = null;
		let timer = null;
		let canceled = false;
		const listen = async () => {
			const permission = await Location.getForegroundPermissionsAsync();
			if (canceled || subscription || !permission.granted || permission.android?.accuracy === 'coarse') return;

			subscription = GnssStatus.addListener('onChange', setStatus);
			clearInterval(timer);
		};
		const attempt = () => {
			if (!subscription) listen().catch(err => console.warn('Satellites not read:', err.message));
		};
		timer = setInterval(attempt, RETRY_MS);
		attempt();

		return () => {
			canceled = true;
			clearInterval(timer);
			subscription?.remove();
			setStatus(null);
		};
	}, [active, foreground]);

	return status;
};
