const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

// The ninja of the default CMake (3.22.1) fails on Windows once an object path passes 260 characters, even with long paths enabled in the system.
// This CMake ships a ninja that handles them; the Android Gradle plugin installs it when the SDK lacks it.
const CMAKE_VERSION = '4.1.2';
const IS_WINDOWS = 'System.getProperty(\'os.name\').startsWith(\'Windows\')';

const APP_SNIPPET = `
if (${IS_WINDOWS}) {
    android.externalNativeBuild.cmake.version = '${CMAKE_VERSION}'
}
`;

// Libraries such as expo-modules-core build their own native code. The app is set in its own file: the React Native root plugin evaluates it
// before the end of the root build file, when its version can no longer change.
const LIBRARY_SNIPPET = `
if (${IS_WINDOWS}) {
    subprojects {
        plugins.withId('com.android.library') { android.externalNativeBuild.cmake.version = '${CMAKE_VERSION}' }
    }
}
`;

const append = snippet => modConfig => {
	if (!modConfig.modResults.contents.includes(snippet)) modConfig.modResults.contents += snippet;

	return modConfig;
};

module.exports = config => withProjectBuildGradle(withAppBuildGradle(config, append(APP_SNIPPET)), append(LIBRARY_SNIPPET));
