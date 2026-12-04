import { StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '../state/ThemeContext';
import { colors, control, CONTROL_HEIGHT, MIN_TOUCH, radius, spacing, tint, typography } from '../theme';
import { Hint } from './Field';
import { haptics } from './haptics';
import { Icon } from './Icon';
import { Touchable } from './Touchable';

// The gap between a segmented control and its segments.
const SEGMENT_INSET = 3;

const styles = StyleSheet.create({
	switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
	switchText: { flex: 1, gap: 4 },
	switchLabel: typography.label,
	segmented: { flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, padding: SEGMENT_INSET },
	segment: { flex: 1, minHeight: CONTROL_HEIGHT - 2 * (SEGMENT_INSET + 1), alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - SEGMENT_INSET, borderWidth: 1, borderColor: 'transparent' },
	segmentText: { ...typography.body, color: colors.textMuted, fontWeight: '600' },
	segmentTextSelected: { color: colors.text },
	stepper: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm },
	stepButton: { ...control, width: MIN_TOUCH, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
	stepText: { color: colors.text, fontSize: 22 },
	stepValue: { ...typography.title, minWidth: 36, textAlign: 'center' },
	option: { ...control, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.chip },
	optionMarked: { borderStyle: 'dashed', borderColor: colors.amber },
	optionDisabled: { opacity: 0.5 },
	optionText: { flex: 1, gap: 2 },
	optionTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
	optionLabel: typography.body,
	optionInfo: typography.caption,
	optionDetail: { ...typography.caption, fontWeight: '600' },
	optionDetailGood: { color: colors.green },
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

export const Stepper = ({ value, min, max, onChange, label }) => {
	const step = next => {
		if (next === value) return;

		haptics.select();
		onChange(next);
	};

	return (
		<View style={styles.stepper} accessibilityLabel={label}>
			<Touchable haptic={null} style={styles.stepButton} onPress={() => step(Math.max(min, value - 1))} accessibilityLabel="-"><Text style={styles.stepText}>-</Text></Touchable>
			<Text style={styles.stepValue}>{value}</Text>
			<Touchable haptic={null} style={styles.stepButton} onPress={() => step(Math.min(max, value + 1))} accessibilityLabel="+"><Text style={styles.stepText}>+</Text></Touchable>
		</View>
	);
};

// detail: a fact about the option, set apart from its description; detailTone 'good' marks a positive one. marked: shown in place of the selected option. dimmed: looks unavailable, but may still react to a tap.
export const Option = ({ label, badge, info, detail, detailTone, selected, marked, dimmed, disabled, onPress, style }) => {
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
				{detail ? <Text style={[styles.optionDetail, detailTone === 'good' && styles.optionDetailGood]}>{detail}</Text> : null}
			</View>
			{selected && <Icon name="check" size={20} color={accentBright} />}
		</Touchable>
	);
};
