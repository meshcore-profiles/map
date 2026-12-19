const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { AndroidConfig, withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

const VERSIONS = Object.fromEntries(readFileSync(join(__dirname, '../../../.tool-versions'), 'utf8').trim().split(/\r?\n/).map(line => line.split(/\s+/)));
const [major, minor] = VERSIONS['android-platforms'].replace('android-', '').split('.');

// Expo reads compileSdkVersion as an integer, so a minor SDK release can only be set on each Android project.
const COMPILE_SDK = `subprojects {
    ['com.android.application', 'com.android.library'].each { id ->
        pluginManager.withPlugin(id) {
            androidComponents.finalizeDsl { android ->
                android.compileSdk { version = release(${major}) { minorApiLevel = ${minor} } }
            }
        }
    }
}

`;
const ANCHOR = 'apply plugin: "expo-root-project"';

const withCompileSdk = config => withProjectBuildGradle(config, mod => {
	const { contents } = mod.modResults;
	if (!contents.includes(ANCHOR)) throw new Error('withAndroidToolchain: the root build.gradle has changed');
	if (!contents.includes(COMPILE_SDK)) mod.modResults.contents = contents.replace(ANCHOR, COMPILE_SDK + ANCHOR);

	return mod;
});

module.exports = config => withGradleProperties(withCompileSdk(config), mod => {
	const { updateAndroidBuildProperty } = AndroidConfig.BuildProperties;
	updateAndroidBuildProperty(mod.modResults, 'android.targetSdkVersion', major);
	updateAndroidBuildProperty(mod.modResults, 'android.buildToolsVersion', VERSIONS['android-build-tools']);
	updateAndroidBuildProperty(mod.modResults, 'ndkVersion', VERSIONS['android-ndk']);
	// Older Ninja versions fail on long paths in the Windows build.
	updateAndroidBuildProperty(mod.modResults, 'android.cmakeVersion', VERSIONS['android-cmake']);
	return mod;
});
