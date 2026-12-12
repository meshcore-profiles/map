const { withAppBuildGradle } = require('expo/config-plugins');

// Gradle bundles the JavaScript of a release build again only when the files under the app's folder change. The shared code and the translations lie
// outside of it, so without this an APK can silently keep their old versions.
const SNIPPET = `
tasks.matching { it.name.startsWith('createBundle') && it.name.endsWith('JsAndAssets') }.configureEach {
    ['packages/core/src', 'locales', 'apps/web/public/icons'].each { folder ->
        inputs.dir(new File(rootDir, "../../../\${folder}")).withPathSensitivity(PathSensitivity.RELATIVE)
    }
}
`;

module.exports = config => withAppBuildGradle(config, modConfig => {
	if (!modConfig.modResults.contents.includes(SNIPPET)) modConfig.modResults.contents += SNIPPET;

	return modConfig;
});
