import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@mobile/ui/Icon';
import { Touchable } from '@mobile/ui/Touchable';
import { useTheme } from '../state/ThemeContext';
import { colors, radius, spacing, tint, typography } from '../theme';

const styles = StyleSheet.create({
	chip: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
	text: typography.secondary,
	textSelected: { color: colors.text, fontWeight: '600' },
	row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

export const Chip = ({ label, selected, onPress, color, icon }) => {
	const { accent, accentBright } = useTheme();
	const fill = color ?? accent;

	return (
		<Touchable
			haptic="select"
			onPress={onPress}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: selected }}
			style={[styles.chip, selected && tint(fill)]}
		>
			{icon && <Icon name={icon} size={16} color={selected ? (color ?? accentBright) : colors.textMuted} />}
			<Text style={[styles.text, selected && styles.textSelected]}>{label}</Text>
		</Touchable>
	);
};

export const ChipRow = ({ children }) => <View style={styles.row}>{children}</View>;
