import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { loadAppConfig } from '../data/appConfig';
import { useOnResume } from './useOnResume';

const AppConfigContext = createContext(null);

// The server's config for the whole app; null until it is known. A launch that had to use the built-in defaults tries again on the next return to the app.
export const AppConfigProvider = ({ children }) => {
	const [config, setConfig] = useState(null);

	const load = useCallback(() => {
		loadAppConfig().then(next => setConfig(current => (current && next.isFallback ? current : next)));
	}, []);

	useEffect(load, [load]);
	useOnResume(() => {
		if (config?.isFallback) load();
	});

	return <AppConfigContext.Provider value={config}>{children}</AppConfigContext.Provider>;
};

export const useAppConfig = () => useContext(AppConfigContext);
