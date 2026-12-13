const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

module.exports = config => withGradleProperties(config, mod => {
	const { updateAndroidBuildProperty } = AndroidConfig.BuildProperties;
	updateAndroidBuildProperty(mod.modResults, 'android.targetSdkVersion', '37');
	updateAndroidBuildProperty(mod.modResults, 'ndkVersion', '30.0.16248370');
	// Older Ninja versions fail on long paths in the Windows build.
	updateAndroidBuildProperty(mod.modResults, 'android.cmakeVersion', '4.1.2');
	return mod;
});
