import { createContext, useContext } from 'react';
import { DEFAULT_THEME, getTheme, THEMES } from '@meshcore-map/core/themes';
import { useSettings } from './SettingsContext';

const ThemeContext = createContext(THEMES[DEFAULT_THEME]);

// Onboarding overrides the saved region to keep the global theme throughout setup.
export const ThemeProvider = ({ region, children }) => {
	const { settings } = useSettings();

	return <ThemeContext.Provider value={getTheme(region ?? settings.region)}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
