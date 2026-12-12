const { execFileSync } = require('node:child_process');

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
	extra: { ...config.extra, buildTime: new Date().toISOString(), commit: gitCommit(), mapLibreVersion: require('@maplibre/maplibre-react-native/package.json').version },
});
