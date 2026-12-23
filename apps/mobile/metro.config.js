const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Both are outside every workspace, so Expo does not watch them and edits would never reach the bundle.
config.watchFolders.push(path.resolve(__dirname, '../../locales'), path.resolve(__dirname, '../../global/mobile'));

module.exports = config;
