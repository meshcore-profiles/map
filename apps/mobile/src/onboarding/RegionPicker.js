import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { typography } from '../theme';
import { SegmentedControl } from '../ui/Choice';
import { InfoCard, translucent } from './parts';
import { REGIONS } from './useRegionSizes';

const styles = StyleSheet.create({
	disabled: { opacity: 0.5 },
	info: typography.secondary,
});

// The choice between the node sets side by side, with what the chosen one means below it.
export const RegionPicker = ({ region, disabled, onChange }) => {
	const { t } = useI18n();

	return (
		<InfoCard>
			<View style={disabled && styles.disabled} pointerEvents={disabled ? 'none' : 'auto'}>
				<SegmentedControl style={translucent} value={region} onChange={onChange} options={REGIONS.map(scope => ({ value: scope, label: t(`onboarding:region.${scope}.title`) }))} />
			</View>
			<Text style={styles.info}>{t(`onboarding:region.${region}.info`)}</Text>
		</InfoCard>
	);
};
