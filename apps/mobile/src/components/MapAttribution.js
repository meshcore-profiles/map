import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '../state/ThemeContext';
import { colors, radius, spacing } from '../theme';
import { openLink } from '../ui/openLink';
import { MAP_LOGOS } from './mapLogos';

// Room left for the buttons in the bottom right corner of the map screen.
const CONTROLS_WIDTH = 72;

const styles = StyleSheet.create({
	root: { position: 'absolute', left: spacing.sm, alignItems: 'flex-start' },
	rootCentered: { alignItems: 'center' },
	inline: { alignSelf: 'flex-start', alignItems: 'flex-start' },
	inlineCentered: { alignSelf: 'center', alignItems: 'center' },
	box: { backgroundColor: colors.attributionBg, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 },
	logo: { marginBottom: spacing.xs },
	text: { color: colors.text, fontSize: 7.5, lineHeight: 11 },
	textCentered: { textAlign: 'center' },
});

// The credits are the website's own strings (locale "basemap:attribution"): plain text with <a href> links and the &copy; entity.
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

// Always visible credits of the active basemap, as the website shows them (the licenses of the tile providers require them); the links open the providers' terms.
// Pass the bottom panel height as offset and reserve space for map controls with right. inline: placed by the parent instead of at the bottom, where a panel
// of unknown height would hide it. centered: in the middle of the width left, where no buttons lie on the map (inline: of the parent).
export const MapAttribution = memo(({ html, logo, offset = 0, right = CONTROLS_WIDTH, inline = false, centered = false }) => {
	const { accentBright } = useTheme();
	const insets = useSafeAreaInsets();
	const parts = useMemo(() => (html ? parse(html) : []), [html]);

	if (!parts.length) return null;

	return (
		<View style={inline ? [styles.inline, centered && styles.inlineCentered] : [styles.root, centered && styles.rootCentered, { right, bottom: offset ? offset + spacing.sm : insets.bottom + spacing.sm }]} pointerEvents="box-none">
			{logo && (
				<Pressable style={styles.logo} onPress={() => openLink(logo.url)} accessibilityRole="link" accessibilityLabel={logo.alt}>
					<SvgXml xml={MAP_LOGOS[logo.id]} width={logo.width} height={logo.height} />
				</Pressable>
			)}
			<View style={styles.box} pointerEvents="box-none">
				<Text style={[styles.text, centered && styles.textCentered]}>
					{parts.map((part, index) => (part.url
						? <Text key={index} style={{ color: accentBright }} onPress={() => openLink(part.url)}>{part.text}</Text>
						: part.text))}
				</Text>
			</View>
		</View>
	);
});
