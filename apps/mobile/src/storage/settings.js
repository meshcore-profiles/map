import { deviceLocale } from '../i18n/languages';
import { readJson, writeJson } from './files';
import { createDefaultSettings as defaultsFor, resetSettings, sanitizeSettings } from './settingsSchema';

const FILE = 'settings.json';

export const createDefaultSettings = () => defaultsFor(deviceLocale());

export const loadSettings = async () => sanitizeSettings(await readJson(FILE), deviceLocale());

export const saveSettings = settings => writeJson(FILE, settings);

export const resetSavedSettings = async () => saveSettings(resetSettings(await loadSettings(), deviceLocale()));
