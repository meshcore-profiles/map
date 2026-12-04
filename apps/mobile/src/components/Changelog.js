import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { card, colors, radius, spacing, typography } from '../theme';

const BULLET_SIZE = 5;

const styles = StyleSheet.create({
	entry: { ...card, gap: spacing.sm },
	head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
	version: typography.label,
	date: typography.caption,
	change: { flexDirection: 'row', gap: spacing.sm },
	// Centered on the first line of the text beside it.
	bullet: { width: BULLET_SIZE, height: BULLET_SIZE, borderRadius: radius.full, backgroundColor: colors.textMuted, marginTop: (typography.secondary.lineHeight - BULLET_SIZE) / 2 },
	text: { ...typography.secondary, color: colors.text, flex: 1 },
});

export const Changelog = () => {
	const { tRaw } = useI18n();

	return (tRaw('appChangelog:entries') ?? []).map(entry => (
		<View key={entry.version} style={styles.entry}>
			<View style={styles.head}>
				<Text style={styles.version} accessibilityRole="header">{`v${entry.version}`}</Text>
				<Text style={styles.date}>{entry.date}</Text>
			</View>
			{entry.changes.map(change => (
				<View key={change} style={styles.change}>
					<View style={styles.bullet} />
					<Text style={styles.text}>{change.replace(/<[^>]+>/g, '')}</Text>
				</View>
			))}
		</View>
	));
};
