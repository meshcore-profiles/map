import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { spacing, typography } from '../theme';
import { SegmentedControl } from '../ui/Choice';
import { InfoCard } from './parts';
import { REGIONS } from './useRegionSizes';

const styles = StyleSheet.create({
	disabled: { opacity: 0.5 },
	text: { gap: spacing.sm },
	info: typography.secondary,
	note: typography.caption,
});

// The choice between the node sets side by side, with what the chosen one means below it.
export const RegionPicker = ({ region, disabled, onChange }) => {
	const { t } = useI18n();

	return (
		<InfoCard>
			<View style={disabled && styles.disabled} pointerEvents={disabled ? 'none' : 'auto'}>
				<SegmentedControl value={region} onChange={onChange} options={REGIONS.map(scope => ({ value: scope, label: t(`mobile:onboarding.region.${scope}.title`) }))} />
			</View>
			<View style={styles.text}>
				<Text style={styles.info}>{t(`mobile:onboarding.region.${region}.info`)}</Text>
				<Text style={styles.note}>{t('mobile:onboarding.region.note')}</Text>
			</View>
		</InfoCard>
	);
};
