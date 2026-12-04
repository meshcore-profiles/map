import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, tint, typography } from '../theme';

const styles = StyleSheet.create({
	badge: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 1 },
	text: typography.small,
	neutral: { borderColor: colors.borderStrong },
	neutralText: { color: colors.textMuted },
});

const TONES = { good: colors.green, warn: colors.amber };

// A small mark next to a label. tone: 'good', 'warn', or 'neutral' for a plain fact.
export const Badge = ({ label, tone = 'good' }) => {
	const color = TONES[tone];

	return (
		<View style={[styles.badge, color ? tint(color) : styles.neutral]}>
			<Text style={[styles.text, color ? { color } : styles.neutralText]}>{label}</Text>
		</View>
	);
};
