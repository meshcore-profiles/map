const { withAndroidStyles } = require('expo/config-plugins');

// `userInterfaceStyle` is applied after the activity is themed: with DayNight a light system theme gives dark scrollbars on the dark app.
module.exports = config => withAndroidStyles(config, modConfig => {
	const theme = modConfig.modResults.resources.style.find(style => style.$.name === 'AppTheme');
	if (!theme) throw new Error('AppTheme is missing from styles.xml.');
	theme.$.parent = 'Theme.AppCompat.NoActionBar';

	return modConfig;
});
