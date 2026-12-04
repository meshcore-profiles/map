import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgUri } from 'react-native-svg';
import { useTheme } from '../state/ThemeContext';
import { colors, radius, spacing } from '../theme';
import { openLink } from '../ui/openLink';

const styles = StyleSheet.create({
	root: { position: 'absolute', left: spacing.sm, right: 72, alignItems: 'flex-start' },
	box: { backgroundColor: 'rgba(18, 21, 28, 0.72)', borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 },
	logo: { marginBottom: spacing.xs },
	text: { color: colors.textMuted, fontSize: 10.5, lineHeight: 14 },
});

// The credits are the website's own strings (locale "map:tilesAttribution"): plain text with <a href> links and the &copy; entity.
const LINK = /<a href="([^"]+)">(.*?)<\/a>/g;

const parse = html => {
	const parts = [];
	let last = 0;

	for (const match of html.matchAll(LINK)) {
		if (match.index > last) parts.push({ text: html.slice(last, match.index) });
		parts.push({ text: match[2], url: match[1] });
		last = match.index + match[0].length;
	}
	if (last < html.length) parts.push({ text: html.slice(last) });

	return parts.map(part => ({ ...part, text: part.text.replaceAll('&copy;', '©') }));
};

// The logo is a remote file, so without a connection only the text credits remain.
const reportLogoError = error => console.warn('Cannot load the map logo:', error.message);

// Always visible credits of the active basemap, as the website shows them (the licenses of the tile providers require them); the links open the providers' terms.
export const MapAttribution = memo(({ html, logo }) => {
	const { accentBright } = useTheme();
	const insets = useSafeAreaInsets();
	const parts = useMemo(() => (html ? parse(html) : []), [html]);

	if (!parts.length) return null;

	return (
		<View style={[styles.root, { bottom: insets.bottom + spacing.sm }]} pointerEvents="box-none">
			{logo && (
				<Pressable style={styles.logo} onPress={() => openLink(logo.url)} accessibilityRole="link" accessibilityLabel={logo.alt}>
					<SvgUri uri={logo.src} width={logo.width} height={logo.height} onError={reportLogoError} />
				</Pressable>
			)}
			<View style={styles.box} pointerEvents="box-none">
				<Text style={styles.text}>
					{parts.map((part, index) => (part.url
						? <Text key={index} style={{ color: accentBright }} onPress={() => openLink(part.url)}>{part.text}</Text>
						: part.text))}
				</Text>
			</View>
		</View>
	);
});
