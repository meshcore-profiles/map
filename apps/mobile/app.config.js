const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseEnv } = require('node:util');

// app.json stays the single static source for the rest, since the web server also reads it (routes/AppLinks.js).
const gitCommit = () => {
	try {
		return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
	} catch {
		return null;
	}
};

// From the environment (the release workflow) or the .env of the repo root; only this value of it goes into the app.
const bugsnagApiKey = () => {
	if (process.env.BUGSNAG_API_KEY) return process.env.BUGSNAG_API_KEY;
	try {
		return parseEnv(readFileSync(join(__dirname, '../../.env'), 'utf8')).BUGSNAG_API_KEY || null;
	} catch {
		return null;
	}
};

module.exports = ({ config }) => ({
	...config,
	extra: {
		...config.extra,
		buildTime: new Date().toISOString(),
		commit: gitCommit(),
		bugsnagApiKey: bugsnagApiKey(),
		versionCode: process.env.ANDROID_VERSION_CODE || process.env.BUILD_NUMBER || null,
		mapLibreVersion: require('@maplibre/maplibre-react-native/package.json').version,
		appLicense: readFileSync(join(__dirname, 'LICENSE'), 'utf8').trim(),
		iconLicenses: readFileSync(join(__dirname, '../web/public/icons/THIRD_PARTY_LICENSES.txt'), 'utf8').trim(),
	},
});
