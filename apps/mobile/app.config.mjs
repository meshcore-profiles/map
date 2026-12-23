import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import mapLibre from '@maplibre/maplibre-react-native/package.json' with { type: 'json' };

// app.json stays the single static source for the rest, since the web server also reads it (routes/AppLinks.js).
const gitCommit = () => {
	try {
		return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
	} catch {
		return null;
	}
};

// From the .env of the repo root, else the environment (the release workflow); only this value of the file goes into the app.
// The file comes first: a variable of the same name set for another project on the computer must not get into the app.
const bugsnagApiKey = () => {
	try {
		const value = parseEnv(readFileSync(join(import.meta.dirname, '../../.env'), 'utf8')).BUGSNAG_API_KEY;
		if (value) return value;
	} catch {
		// No .env, as in the release workflow.
	}
	return process.env.BUGSNAG_API_KEY || null;
};

export default ({ config }) => ({
	...config,
	extra: {
		...config.extra,
		buildTime: new Date().toISOString(),
		commit: gitCommit(),
		bugsnagApiKey: bugsnagApiKey(),
		versionCode: process.env.ANDROID_VERSION_CODE || process.env.BUILD_NUMBER || null,
		mapLibreVersion: mapLibre.version,
		appLicense: readFileSync(join(import.meta.dirname, 'LICENSE'), 'utf8').trim(),
		iconLicenses: readFileSync(join(import.meta.dirname, '../web/public/icons/THIRD_PARTY_LICENSES.txt'), 'utf8').trim(),
	},
});
