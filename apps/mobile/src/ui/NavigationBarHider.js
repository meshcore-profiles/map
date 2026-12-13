import { useEffect } from 'react';
import SystemBars from '../../modules/system-bars';
import { useSettings } from '../state/SettingsContext';

export const canHideNavigationBar = SystemBars !== null;

let hiders = 0;

const hide = () => {
	hiders++;
	SystemBars.setNavigationBarHidden(true);

	return () => {
		hiders--;
		// Deferred: one panel replacing another must not flash the bar.
		setImmediate(() => hiders === 0 && SystemBars.setNavigationBarHidden(false));
	};
};

// The bar stays hidden while any of these is mounted, and each new one hides it again after the user has swiped it back.
export const PanelNavigationBarHider = () => {
	const { settings, guideOpen } = useSettings();
	// The setup guide hides the bar whatever the setting says.
	const hiding = canHideNavigationBar && (settings.hideNavigationBar || !settings.onboardingDone || guideOpen);

	useEffect(() => hiding ? hide() : undefined, [hiding]);

	return null;
};
