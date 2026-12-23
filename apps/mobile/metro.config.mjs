import path from 'node:path';
import { getDefaultConfig } from 'expo/metro-config';

const config = getDefaultConfig(import.meta.dirname);

// Both are outside every workspace, so Expo does not watch them and edits would never reach the bundle.
config.watchFolders.push(path.resolve(import.meta.dirname, '../../locales'), path.resolve(import.meta.dirname, '../../global/mobile'));

export default config;
