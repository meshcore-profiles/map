import { setNumberLanguage } from '/core/format.js';
import { createI18n } from '/core/i18n.js';

setNumberLanguage(window.MAP_CONFIG.languageCode);

export const { t, tRaw } = createI18n({
	getBundle: () => window.MAP_CONFIG.i18n,
	getLanguage: () => window.MAP_CONFIG.languageCode,
});
