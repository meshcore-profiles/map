import { mayBeFromPoland } from '@meshcore-map/core/home-location';
import { regionForLocale } from '@meshcore-map/core/sites';
import { deviceLocale } from '../i18n/deviceLocale';
import { useSettings } from './SettingsContext';

// Whether choosing between the Polish node set and the whole world makes sense for the user: they have it saved, their device is set to Poland, or their location
// lies in or near it. For anyone else the Polish set is no use, so the choice is not shown and the whole world stays.
// Read once: the phone's region does not change while the app runs, and the lookup is not free.
const DEVICE_REGION = regionForLocale(deviceLocale());

export const useRegionChoice = () => {
	const { settings } = useSettings();

	return settings.region === 'pl' || mayBeFromPoland(DEVICE_REGION, settings.location);
};
