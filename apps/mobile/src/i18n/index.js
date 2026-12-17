import { createContext, useContext, useMemo } from 'react';
import { setNumberLanguage } from '@meshcore-map/core/format';
import { createI18n } from '@meshcore-map/core/i18n';
import { useSettings } from '../state/SettingsContext';
import { deviceLocale } from './languages';

// The repo-root locales/ directory is shared with the website (the same files feed the server-side i18next); the app-only strings are in the mobile/ subfolder of each language.
import plCommon from '../../../../locales/pl/common.json';
import plMap from '../../../../locales/pl/map.json';
import plNode from '../../../../locales/pl/node.json';
import plBasemap from '../../../../locales/pl/basemap.json';
import plDeletion from '../../../../locales/pl/deletion.json';
import plFilters from '../../../../locales/pl/filters.json';
import plMeasure from '../../../../locales/pl/measure.json';
import plRoute from '../../../../locales/pl/route.json';
import plTerrain from '../../../../locales/pl/terrain.json';
import plCoverage from '../../../../locales/pl/coverage.json';
import plStats from '../../../../locales/pl/stats.json';
import plSettings from '../../../../locales/pl/settings.json';
import plLegend from '../../../../locales/pl/legend.json';
import plMobile from '../../../../locales/pl/mobile/mobile.json';
import plOnboarding from '../../../../locales/pl/mobile/onboarding.json';
import plLocation from '../../../../locales/pl/mobile/location.json';
import plOfflineAreas from '../../../../locales/pl/mobile/offlineAreas.json';
import plAppChangelog from '../../../../locales/pl/mobile/appChangelog.json';
import enCommon from '../../../../locales/en/common.json';
import enMap from '../../../../locales/en/map.json';
import enNode from '../../../../locales/en/node.json';
import enBasemap from '../../../../locales/en/basemap.json';
import enDeletion from '../../../../locales/en/deletion.json';
import enFilters from '../../../../locales/en/filters.json';
import enMeasure from '../../../../locales/en/measure.json';
import enRoute from '../../../../locales/en/route.json';
import enTerrain from '../../../../locales/en/terrain.json';
import enCoverage from '../../../../locales/en/coverage.json';
import enStats from '../../../../locales/en/stats.json';
import enSettings from '../../../../locales/en/settings.json';
import enLegend from '../../../../locales/en/legend.json';
import enMobile from '../../../../locales/en/mobile/mobile.json';
import enOnboarding from '../../../../locales/en/mobile/onboarding.json';
import enLocation from '../../../../locales/en/mobile/location.json';
import enOfflineAreas from '../../../../locales/en/mobile/offlineAreas.json';
import enAppChangelog from '../../../../locales/en/mobile/appChangelog.json';

const BUNDLES = {
	pl: { common: plCommon, map: plMap, node: plNode, basemap: plBasemap, deletion: plDeletion, filters: plFilters, measure: plMeasure, route: plRoute, terrain: plTerrain, coverage: plCoverage, stats: plStats, settings: plSettings, legend: plLegend, mobile: plMobile, onboarding: plOnboarding, location: plLocation, offlineAreas: plOfflineAreas, appChangelog: plAppChangelog },
	en: { common: enCommon, map: enMap, node: enNode, basemap: enBasemap, deletion: enDeletion, filters: enFilters, measure: enMeasure, route: enRoute, terrain: enTerrain, coverage: enCoverage, stats: enStats, settings: enSettings, legend: enLegend, mobile: enMobile, onboarding: enOnboarding, location: enLocation, offlineAreas: enOfflineAreas, appChangelog: enAppChangelog },
};

const resolveLanguage = preference => {
	if (preference === 'pl' || preference === 'en') return preference;

	return deviceLocale().toLowerCase().startsWith('pl') ? 'pl' : 'en';
};

const createTranslator = language => createI18n({ getBundle: () => BUNDLES[language], getLanguage: () => language });

// For the crash screen, which is outside the providers.
let shownLanguage = null;

export const getFallbackI18n = () => {
	const language = shownLanguage ?? resolveLanguage();

	return { language, ...createTranslator(language) };
};

const I18nContext = createContext(null);

export const I18nProvider = ({ children }) => {
	const { settings } = useSettings();
	const language = resolveLanguage(settings.language);
	shownLanguage = language;
	setNumberLanguage(language);

	const value = useMemo(() => ({
		language,
		// Numbers and dates are written the way of the app's language, which may differ from the phone's.
		formatNumber: number => number.toLocaleString(language),
		formatDate: date => date.toLocaleDateString(language),
		formatTime: date => date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' }),
		formatDateTime: date => date.toLocaleString(language),
		...createTranslator(language),
	}), [language]);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);
