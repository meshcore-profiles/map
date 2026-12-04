import { deviceLocale } from '../i18n/deviceLocale';
import { readJson, writeJson } from './files';
import { createDefaultSettings as defaultsFor, sanitizeSettings } from './settingsSchema';

const FILE = 'settings.json';

export const createDefaultSettings = () => defaultsFor(deviceLocale());

export const loadSettings = async () => sanitizeSettings(await readJson(FILE), deviceLocale());

export const saveSettings = settings => writeJson(FILE, settings);
