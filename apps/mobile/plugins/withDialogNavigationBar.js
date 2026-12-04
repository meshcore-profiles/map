const { mkdirSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// Every React Native Modal is its own window, and each one draws the system's translucent backing under the three-button navigation bar. They add up,
// so a menu or a tooltip darkened the bar. Dialogs get no backing of their own; the one of the activity shows through them.
// The style replaces React Native's Theme.FullScreenDialog, so it repeats its items (ReactAndroid res/views/modal): check them when upgrading.
const STYLES = `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools">
	<style name="Theme.FullScreenDialog">
		<item name="android:windowNoTitle">true</item>
		<item name="android:windowIsFloating">false</item>
		<item name="android:windowBackground">@android:color/transparent</item>
		<item name="android:windowDrawsSystemBarBackgrounds">true</item>
		<item name="android:statusBarColor">@android:color/transparent</item>
		<item name="android:enforceNavigationBarContrast" tools:targetApi="29">false</item>
		<item name="android:windowLightNavigationBar" tools:targetApi="27">@bool/dialog_light_navigation_bar</item>
	</style>
</resources>
`;

// React Native leaves the buttons of a window without the backing alone, so they follow the system theme here, as the activity's do.
const bool = value => `<?xml version="1.0" encoding="utf-8"?>
<resources>
	<bool name="dialog_light_navigation_bar">${value}</bool>
</resources>
`;

const FILES = {
	'values/dialog_styles.xml': STYLES,
	'values/dialog_bools.xml': bool(true),
	'values-night/dialog_bools.xml': bool(false),
};

module.exports = config => withDangerousMod(config, ['android', modConfig => {
	const res = join(modConfig.modRequest.platformProjectRoot, 'app/src/main/res');

	for (const [file, content] of Object.entries(FILES)) {
		const target = join(res, file);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, content);
	}

	return modConfig;
}]);
