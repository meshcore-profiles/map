import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NativeHider from '../../modules/navigation-bar';
import { useSettings } from '../state/SettingsContext';

const styles = StyleSheet.create({
	hider: { position: 'absolute', width: 0, height: 0 },
});

export const canHideNavigationBar = NativeHider !== null;

const listeners = new Set();
let openPanels = 0;

const changePanels = step => {
	openPanels += step;
	for (const listener of listeners) listener();
};

const subscribe = listener => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const hasOpenPanel = () => openPanels > 0;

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

export const PanelNavigationBarHider = () => {
	const hiding = useHiding();

	useEffect(() => {
		changePanels(1);
		return () => changePanels(-1);
	}, []);

	return hiding ? <NativeHider style={styles.hider} /> : null;
};

// For the windows opened over a panel (dropdowns, dialogs, tooltips), which would bring the bar back.
export const OverlayNavigationBarHider = () => {
	const hiding = useHiding();
	const overPanel = useSyncExternalStore(subscribe, hasOpenPanel);

	return hiding && overPanel ? <NativeHider style={styles.hider} /> : null;
};
