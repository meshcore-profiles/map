import { normalizeMapLanguage } from '/core/map-language.js';
import { MAX_VIEW_ZOOM } from '/core/sites.js';
import { readStored, readStoredJson, removeStored, writeStored } from './storage.js';

const VIEW_KEY = 'lastView';
const MAP_LANGUAGE_KEY = 'mapLanguage';
export const MAP_PERSPECTIVE_KEY = 'mapPerspective';
export const MAP_RELIEF_KEY = 'mapRelief';
// The head of index.ejs reads the same key.
export const APPEARANCE_KEY = 'appearance';

// Keys restored by "Reset settings" (filters and tool data stay).
export const SETTING_KEYS = ['closeFiltersOnApply', 'coverageStyle', 'customApiKeys', 'baseMapSelected', 'haptics', 'rememberView', 'showScale', 'showNodeNames', 'showAddButton', 'potatoMode', APPEARANCE_KEY, MAP_LANGUAGE_KEY, MAP_PERSPECTIVE_KEY, MAP_RELIEF_KEY, VIEW_KEY];

export const readFlag = (key, fallback) => {
	const value = readStored(key);
	return value === null ? fallback : value === '1';
};

export const writeFlag = (key, value) => writeStored(key, value ? '1' : '0');

export const potatoMode = readFlag('potatoMode', false);

// The map reads its animation options only when created, so the page reloads after a change.
export const initPotatoModeSetting = input => {
	document.documentElement.classList.toggle('potato-mode', potatoMode);
	input.checked = potatoMode;
	input.addEventListener('change', () => {
		writeFlag('potatoMode', input.checked);
		location.reload();
	});
};

export const readSavedView = () => {
	const view = readStoredJson(VIEW_KEY);
	const valid = Number.isFinite(view?.lat) && Number.isFinite(view?.lon) && Number.isFinite(view?.zoom) && Math.abs(view.lat) <= 90 && Math.abs(view.lon) <= 200 && view.zoom >= 0 && view.zoom <= MAX_VIEW_ZOOM;
	return valid ? view : null;
};

export const saveView = (center, zoom) => writeStored(VIEW_KEY, JSON.stringify({ lat: Number(center.lat.toFixed(5)), lon: Number(center.lng.toFixed(5)), zoom }));

// null = the site's default language
export const readMapLanguage = () => normalizeMapLanguage(readStored(MAP_LANGUAGE_KEY));

// Vector maps build their styles at startup, so the page reloads after a language change.
export const initMapLanguageSetting = select => {
	select.value = readMapLanguage() ?? 'auto';
	select.addEventListener('change', () => {
		if (select.value === 'auto') removeStored(MAP_LANGUAGE_KEY);
		else writeStored(MAP_LANGUAGE_KEY, select.value);
		location.reload();
	});
};
