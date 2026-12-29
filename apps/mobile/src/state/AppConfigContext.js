import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { loadAppConfig } from '../data/appConfig';
import { useOnResume } from './useOnResume';

const AppConfigContext = createContext(null);
const RETRY_MS = 60 * 1000;

export const AppConfigProvider = ({ children }) => {
	const [config, setConfig] = useState(null);
	const loading = useRef(false);

	const load = useCallback(() => {
		if (loading.current) return;
		loading.current = true;
		loadAppConfig(saved => setConfig(current => current ?? saved))
			.then(next => setConfig(current => (current && next.isFallback ? current : next)))
			.finally(() => { loading.current = false; });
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
