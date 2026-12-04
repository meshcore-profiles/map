import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, control, spacing, typography } from '../theme';

const styles = StyleSheet.create({
	label: typography.label,
	hint: typography.secondary,
	field: { gap: spacing.xs },
	fieldLabel: typography.secondary,
	error: { ...typography.secondary, color: colors.redBright },
	input: { ...control, color: colors.text, fontSize: typography.body.fontSize, paddingHorizontal: spacing.md, backgroundColor: colors.bg },
});

export const Label = ({ children }) => <Text style={styles.label}>{children}</Text>;

export const Hint = ({ children, style }) => <Text style={[styles.hint, style]}>{children}</Text>;

export const ErrorText = ({ children }) => <Text style={styles.error} accessibilityLiveRegion="polite">{children}</Text>;

export const Field = ({ label, style, ...props }) => (
	<View style={styles.field}>
		{label && <Text style={styles.fieldLabel}>{label}</Text>}
		<TextInput placeholderTextColor={colors.textMuted} autoCorrect={false} autoCapitalize="none" {...props} style={[styles.input, style]} />
	</View>
);
