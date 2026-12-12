import { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { SITES } from '@meshcore-map/core/sites';
import { getApiBase } from '../config';
import { apiHeaders } from '../data/http';
import { useSettings } from '../state/SettingsContext';
import { colors, MIN_TOUCH, radius } from '../theme';

const LOGO = 34;

const styles = StyleSheet.create({
	box: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
	logo: { width: LOGO, height: LOGO, borderRadius: radius.sm, backgroundColor: colors.bg },
});

export const BrandLogo = () => {
	const { settings } = useSettings();
	const { logo, icon192, mobileLogo } = SITES[settings.region];
	// The header logo, or the PNG icon when that is an SVG (React Native cannot draw SVG images).
	const source = mobileLogo ?? (logo.endsWith('.svg') ? icon192 : logo);
	const uri = source.startsWith('/') ? `${getApiBase()}${source}` : source;
	// A new source object makes the native image load it again. Each region has its own logo, so the User-Agent of the region is sent with it.
	const image = useMemo(() => ({ uri, headers: apiHeaders() }), [uri]);

	return (
		<View style={styles.box}>
			<Image source={image} style={styles.logo} accessibilityIgnoresInvertColors />
		</View>
	);
};
