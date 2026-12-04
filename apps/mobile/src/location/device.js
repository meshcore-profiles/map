import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { searchPosition } from '@meshcore-map/core/location-search';

// Fall back to a recent cached position if the device provides no new fix.
const LAST_KNOWN_MAX_AGE_MS = 10 * 60 * 1000;
// Request high accuracy and let the OS choose the available location sources.
const SEARCH_OPTIONS = { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog: false };
const WATCH_OPTIONS = { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5, mayShowUserSettingsDialog: false };

const toPosition = ({ coords }) => ({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy ?? undefined });

const watchPositions = (options, onPosition) => Location.watchPositionAsync(options, location => onPosition(toPosition(location)));

const ensureServices = async () => {
	if (await Location.hasServicesEnabledAsync()) return true;
	if (Platform.OS !== 'android') return false;

	// Android prompts the user to enable location services and rejects the request if they decline.
	await Location.enableNetworkProviderAsync().catch(err => console.warn('Location left off:', err.message));

	return Location.hasServicesEnabledAsync();
};

const readLastKnown = async () => {
	const last = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS });

	return last && toPosition(last);
};

// Request foreground location and report the best fix so far through onFix.
// approximateOnly reflects the OS permission. It is independent of the accuracy of the fix.
export const locateDevice = async ({ signal, onFix } = {}) => {
	try {
		const permission = await Location.requestForegroundPermissionsAsync();
		if (!permission.granted) return { problem: permission.canAskAgain ? 'denied' : 'blocked' };
		if (!await ensureServices()) return { problem: 'servicesOff' };

		const approximateOnly = permission.android?.accuracy === 'coarse' || permission.ios?.accuracy === 'reduced';
		const found = await searchPosition({ watch: report => watchPositions(SEARCH_OPTIONS, report), onFix, signal, coarse: approximateOnly })
			.catch(err => console.warn('Location search failed:', err.message));
		if (signal?.aborted) return null;

		const position = found ?? await readLastKnown();

		return position ? { position, approximateOnly } : { problem: 'unavailable' };
	} catch (err) {
		console.warn('Location unavailable:', err.message);

		return { problem: 'unavailable' };
	}
};

// Starts location updates only if permission is already granted and location services are enabled.
export const watchDevice = async onPosition => {
	if (!(await Location.getForegroundPermissionsAsync()).granted || !await Location.hasServicesEnabledAsync()) return null;

	return watchPositions(WATCH_OPTIONS, onPosition);
};
