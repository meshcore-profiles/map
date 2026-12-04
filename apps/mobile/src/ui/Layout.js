import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';

const styles = StyleSheet.create({
	actions: { flexDirection: 'row', gap: spacing.sm },
	row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
	label: { ...typography.body, flexShrink: 1 },
	value: { ...typography.body, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
	error: { color: colors.redBright },
});

// Buttons side by side; give each of them "grow" to share the width.
export const ActionRow = ({ children }) => <View style={styles.actions}>{children}</View>;

export const ValueRow = ({ label, value, error }) => (
	<View style={styles.row}>
		<Text style={[styles.label, error && styles.error]} numberOfLines={1}>{label}</Text>
		<Text style={[styles.value, error && styles.error]}>{value}</Text>
	</View>
);
