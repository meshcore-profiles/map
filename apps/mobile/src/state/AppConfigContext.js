import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { loadAppConfig } from '../data/appConfig';
import { useOnResume } from './useOnResume';

const AppConfigContext = createContext(null);
// How often a launch that had to use the built-in defaults tries again while the app stays open.
const RETRY_MS = 60 * 1000;

// The server's config for the whole app; null until it is known. A launch that had to use the built-in defaults tries again while the app is open and on
// return to it.
export const AppConfigProvider = ({ children }) => {
	const [config, setConfig] = useState(null);

	const load = useCallback(() => {
		loadAppConfig().then(next => setConfig(current => (current && next.isFallback ? current : next)));
	}, []);

	useEffect(load, [load]);
	useOnResume(() => {
		if (config?.isFallback) load();
	});

	const isFallback = config?.isFallback === true;
	useEffect(() => {
		if (!isFallback) return undefined;

		const timer = setInterval(() => {
			if (AppState.currentState === 'active') load();
		}, RETRY_MS);

		return () => clearInterval(timer);
	}, [isFallback, load]);

	return <AppConfigContext.Provider value={config}>{children}</AppConfigContext.Provider>;
};

export const useAppConfig = () => useContext(AppConfigContext);
