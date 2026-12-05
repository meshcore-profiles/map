import { StyleSheet, Text } from 'react-native';
import { useTheme } from '../state/ThemeContext';
import { colors, control, CONTROL_HEIGHT, MIN_TOUCH, spacing, typography } from '../theme';
import { Icon } from './Icon';
import { Touchable } from './Touchable';

const styles = StyleSheet.create({
	button: { ...control, borderColor: 'transparent', flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
	secondary: { backgroundColor: colors.chip, borderColor: colors.border },
	ghost: { backgroundColor: 'transparent', borderColor: colors.borderStrong },
	danger: { backgroundColor: colors.red },
	grow: { flex: 1, paddingHorizontal: spacing.sm },
	fit: { flexGrow: 1, flexShrink: 1, paddingHorizontal: spacing.sm },
	pressed: { opacity: 0.8 },
	disabled: { opacity: 0.45 },
	text: { ...typography.body, color: colors.onAccent, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
	ghostText: { color: colors.text },
});

// variant: primary (theme accent), danger, secondary, ghost. grow: takes an equal share of a row. fit: shares the width of a row by the length of the labels.
export const Button = ({ label, onPress, variant = 'primary', disabled, grow, fit, icon }) => {
	const { accent } = useTheme();
	const filled = variant === 'primary' || variant === 'danger';

	return (
		<Touchable
			onPress={onPress}
			hitSlop={(MIN_TOUCH - CONTROL_HEIGHT) / 2}
			disabled={disabled}
			accessibilityState={{ disabled }}
			style={({ pressed }) => [styles.button, styles[variant], variant === 'primary' && { backgroundColor: accent }, pressed && styles.pressed, disabled && styles.disabled, grow && styles.grow, fit && styles.fit]}
		>
			{icon && <Icon name={icon} size={18} color={filled ? colors.onAccent : colors.text} />}
			<Text style={[styles.text, !filled && styles.ghostText]}>{label}</Text>
		</Touchable>
	);
};
