const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// app.json stays the single static source for the rest, since the web server also reads it (routes/AppLinks.js).
const gitCommit = () => {
	try {
		return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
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
		mapLibreVersion: require('@maplibre/maplibre-react-native/package.json').version,
		appLicense: readFileSync(join(__dirname, 'LICENSE'), 'utf8').trim(),
		iconLicenses: readFileSync(join(__dirname, '../web/public/icons/THIRD_PARTY_LICENSES.txt'), 'utf8').trim(),
	},
});
