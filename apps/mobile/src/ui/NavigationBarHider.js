import { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SystemBars from '../../modules/system-bars';
import { useSettings } from '../state/SettingsContext';

export const canHideNavigationBar = SystemBars !== null;
const HIDE_TIMEOUT_MS = 500;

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

const useHideNavigationBar = () => {
	const { settings, guideOpen } = useSettings();
	// The setup guide hides the bar whatever the setting says.
	return canHideNavigationBar && (settings.hideNavigationBar || !settings.onboardingDone || guideOpen);
};

export const usePanelBottomInset = () => {
	const { bottom } = useSafeAreaInsets();
	const hiding = useHideNavigationBar();
	// Ignore the outgoing bar during entry, but leave room if the user swipes it back.
	const [waiting, setWaiting] = useState(hiding && bottom > 0);
	if (waiting && (!hiding || bottom === 0)) setWaiting(false);

	// Android may refuse to hide the bar (split screen, desktop windows), so the panel cannot wait for good.
	useEffect(() => {
		if (!waiting) return undefined;

		const timer = setTimeout(() => setWaiting(false), HIDE_TIMEOUT_MS);
		return () => clearTimeout(timer);
	}, [waiting]);

	return waiting ? 0 : bottom;
};

// The bar stays hidden while any of these is mounted, and each new one hides it again after the user has swiped it back.
export const PanelNavigationBarHider = () => {
	const hiding = useHideNavigationBar();
	useEffect(() => hiding ? hide() : undefined, [hiding]);

	return null;
};
