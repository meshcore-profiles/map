import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setHapticsEnabled } from '@mobile/ui/haptics';
import { setApiRegion } from '../config';
import { setUserAgentRegion } from '../data/http';
import { updateMapHeaders } from '../data/mapRequests';
import { createDefaultSettings, loadSettings, saveSettings } from '../storage/settings';
import { useDebouncedSave } from './useDebouncedSave';

const SettingsContext = createContext(null);
const SAVE_DEBOUNCE_MS = 300;

const save = settings => saveSettings(settings).catch(err => console.error('Failed to save settings:', err));

export const SettingsProvider = ({ children }) => {
	const [settings, setSettings] = useState(createDefaultSettings);
	const [ready, setReady] = useState(false);
	// The setup guide opened again from the settings. Not saved, and the setup stays done: closing the app mid-guide leaves everything as it was.
	const [guideOpen, setGuideOpen] = useState(false);
	const scheduleSave = useDebouncedSave(save, SAVE_DEBOUNCE_MS);

	useEffect(() => {
		loadSettings().then(setSettings).catch(err => console.error('Failed to load settings:', err)).finally(() => setReady(true));
	}, []);

	useEffect(() => {
		if (ready) scheduleSave(settings);
	}, [settings, ready, scheduleSave]);

	useEffect(() => {
		setHapticsEnabled(settings.haptics);
	}, [settings.haptics]);

	// Set while rendering: an effect here would run after the children's effects, which already send requests.
	setApiRegion(settings.region);
	setUserAgentRegion(settings.region);
	useEffect(() => {
		updateMapHeaders();
	}, [settings.region]);

	const update = useCallback(patch => setSettings(current => ({ ...current, ...patch })), []);
	const value = useMemo(() => ({ settings, update, guideOpen, setGuideOpen }), [settings, update, guideOpen]);

	// Nothing is drawn with the defaults in place of the saved settings (a flash of another region and its colors).
	return <SettingsContext.Provider value={value}>{ready ? children : null}</SettingsContext.Provider>;
};

export const useSettings = () => useContext(SettingsContext);
