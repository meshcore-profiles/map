import { StyleSheet, Switch, Text, View } from 'react-native';
import { haptics } from '@mobile/ui/haptics';
import { Icon } from '@mobile/ui/Icon';
import { Touchable } from '@mobile/ui/Touchable';
import { useTheme } from '../state/ThemeContext';
import { colors, control, CONTROL_HEIGHT, MIN_TOUCH, radius, spacing, tint, typography } from '../theme';
import { Hint } from './Field';

const SEGMENT_INSET = 3;

const styles = StyleSheet.create({
	switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
	switchText: { flex: 1, gap: 4 },
	switchLabel: typography.label,
	segmented: { flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, padding: SEGMENT_INSET },
	segment: { flex: 1, minHeight: CONTROL_HEIGHT - 2 * (SEGMENT_INSET + 1), alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - SEGMENT_INSET, borderWidth: 1, borderColor: 'transparent' },
	segmentText: { ...typography.body, color: colors.textMuted, fontWeight: '600' },
	segmentTextSelected: { color: colors.text },
	stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	stepButton: { ...control, width: MIN_TOUCH, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
	stepText: { color: colors.text, fontSize: 22 },
	stepValue: { ...typography.title, minWidth: 36, textAlign: 'center' },
	option: { ...control, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.chip },
	optionMarked: { borderStyle: 'dashed', borderColor: colors.amber },
	optionDisabled: { opacity: 0.5 },
	optionText: { flex: 1, gap: 2 },
	optionTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
	optionLabel: typography.body,
	optionInfo: typography.secondary,
});

export const SwitchRow = ({ label, value, onValueChange, description }) => {
	const { accent } = useTheme();

	return (
		<View style={styles.switchRow}>
			<View style={styles.switchText}>
				<Text style={styles.switchLabel}>{label}</Text>
				{description && <Hint>{description}</Hint>}
			</View>
			<Switch value={value} onValueChange={next => {
				haptics.select();
				onValueChange(next);
			}} trackColor={{ false: colors.borderStrong, true: accent }} thumbColor={value ? colors.onAccent : colors.textMuted} ios_backgroundColor={colors.borderStrong} accessibilityLabel={label} />
		</View>
	);
};

export const SegmentedControl = ({ options, value, onChange, style }) => {
	const { accent } = useTheme();

	return (
		<View style={[styles.segmented, style]} accessibilityRole="radiogroup">
			{options.map(option => {
				const selected = option.value === value;

				return (
					<Touchable
						key={option.value}
						haptic={selected ? null : 'select'}
						onPress={() => onChange(option.value)}
						accessibilityRole="radio"
						accessibilityState={{ selected }}
						style={[styles.segment, selected && tint(accent)]}
					>
						<Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
					</Touchable>
				);
			})}
		</View>
	);
};

const STEP_ACTIONS = [{ name: 'decrement' }, { name: 'increment' }];

// A screen reader takes it for one adjustable value, not two unnamed buttons.
export const Stepper = ({ value, min, max, onChange, label }) => {
	const step = change => {
		const next = Math.min(max, Math.max(min, value + change));
		if (next === value) return;

		haptics.select();
		onChange(next);
	};

	const button = (sign, change) => (
		<Touchable haptic={null} style={styles.stepButton} onPress={() => step(change)} importantForAccessibility="no"><Text style={styles.stepText}>{sign}</Text></Touchable>
	);

	return (
		<View
			style={styles.stepper}
			accessible
			accessibilityRole="adjustable"
			accessibilityLabel={label}
			accessibilityValue={{ min, max, now: value }}
			accessibilityActions={STEP_ACTIONS}
			onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
		>
			{button('-', -1)}
			<Text style={styles.stepValue}>{value}</Text>
			{button('+', 1)}
		</View>
	);
};

// marked: shown in place of the selected option. dimmed: looks unavailable, but may still react to a tap.
export const Option = ({ label, badge, info, selected, marked, dimmed, disabled, onPress, style }) => {
	const { accentBright } = useTheme();

	return (
		<Touchable
			haptic="select"
			style={[styles.option, style, selected && tint(accentBright), marked && styles.optionMarked, (disabled || dimmed) && styles.optionDisabled]}
			disabled={disabled}
			onPress={onPress}
			accessibilityRole="radio"
			accessibilityState={{ selected, disabled: Boolean(disabled) }}
		>
			<View style={styles.optionText}>
				<View style={styles.optionTitle}>
					<Text style={styles.optionLabel}>{label}</Text>
					{badge}
				</View>
				{info ? <Text style={styles.optionInfo}>{info}</Text> : null}
			</View>
			{selected && <Icon name="check" size={20} color={accentBright} />}
		</Touchable>
	);
};
