import { NavigationBar } from 'expo-navigation-bar';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../state/SettingsContext';

export const canHideNavigationBar = Platform.OS === 'android';

// The setup guide hides the bar whatever the setting says.
const useHiding = () => {
	const { settings, guideOpen } = useSettings();

	return canHideNavigationBar && (settings.hideNavigationBar || !settings.onboardingDone || guideOpen);
};

// For a panel that slides up from the bottom: the room it leaves for the navigation bar.
export const usePanelBottomInset = () => {
	const insets = useSafeAreaInsets();

	return useHiding() ? 0 : insets.bottom;
};

// The bar stays hidden while any of these is mounted; windows opened over the panel (dropdowns, dialogs, tooltips) take that over.
export const PanelNavigationBarHider = () => useHiding() ? <NavigationBar hidden /> : null;
