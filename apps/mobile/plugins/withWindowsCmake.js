const { withAppBuildGradle } = require('expo/config-plugins');

// The ninja of the default CMake (3.22.1) fails on Windows once an object path passes 260 characters, even with long paths enabled in the system.
// This CMake ships a ninja that handles them; the Android Gradle plugin installs it when the SDK lacks it.
const CMAKE_VERSION = '4.1.2';
const SNIPPET = `
if (System.getProperty('os.name').startsWith('Windows')) {
    android.externalNativeBuild.cmake.version = '${CMAKE_VERSION}'
}
`;

module.exports = config => withAppBuildGradle(config, modConfig => {
	if (!modConfig.modResults.contents.includes(SNIPPET)) modConfig.modResults.contents += SNIPPET;

	return modConfig;
});
