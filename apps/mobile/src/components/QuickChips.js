import { memo, useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { countByType } from '@meshcore-map/core/nodes';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { useTheme } from '../state/ThemeContext';
import { useRegionChoice } from '../state/useRegionChoice';
import { useRegionSwitch } from '../state/useRegionSwitch';
import { colors, NODE_TYPE_ICONS, radius, spacing, surface, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { Tooltip } from '../ui/Tooltip';

const styles = StyleSheet.create({
	row: { gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs },
	centered: { flexGrow: 1, justifyContent: 'center' },
	chip: { ...surface, height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radius.full },
	text: typography.action,
});

// tooltip: the text of the bubble on a long press, the accessibility label by default.
const Chip = ({ icon, label, onPress, accessibilityLabel, tooltip, accent }) => {
	const { accentBright } = useTheme();

	return (
		<Tooltip text={tooltip ?? accessibilityLabel ?? label} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={({ pressed }) => [styles.chip, accent && { borderColor: accentBright }, pressed && { opacity: 0.8 }]}>
			{icon && <Icon name={icon} size={16} color={accent ? accentBright : colors.text} />}
			<Text style={styles.text}>{label}</Text>
		</Tooltip>
	);
};

// Whether the row has anything to show: the region switch or the counts of the shown nodes.
export const useQuickChipsShown = nodes => useRegionChoice() || nodes.length > 0;

// Without the region switch the counts alone are centered under the search bar.
export const QuickChips = memo(({ nodes, onStats }) => {
	const { formatNumber, t } = useI18n();
	const { settings } = useSettings();
	const switchRegion = useRegionSwitch();
	const regionChoice = useRegionChoice();
	const counts = useMemo(() => countByType(nodes), [nodes]);
	const pl = settings.region === 'pl';

	if (!regionChoice && nodes.length === 0) return null;

	return (
		<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, !regionChoice && styles.centered]} keyboardShouldPersistTaps="handled">
			{regionChoice && <Chip icon="globe" accent label={pl ? t('mobile:chips.poland') : t('map:region.allNodes')} tooltip={pl ? t('map:region.polandOnly') : undefined} accessibilityLabel={t(pl ? 'map:region.showAll' : 'map:region.showPolandOnly')} onPress={() => switchRegion(pl ? 'all' : 'pl')} />}
			{nodes.length > 0 && (
				<>
					<Chip icon={NODE_TYPE_ICONS[2]} label={formatNumber(counts.repeaters)} accessibilityLabel={t('map:counts.repeatersTooltip')} onPress={onStats} />
					<Chip icon={NODE_TYPE_ICONS[1]} label={formatNumber(counts.clients)} accessibilityLabel={t('map:counts.clientsTooltip')} onPress={onStats} />
					<Chip icon={NODE_TYPE_ICONS[3]} label={formatNumber(counts.roomServers)} accessibilityLabel={t('map:counts.roomServersTooltip')} onPress={onStats} />
				</>
			)}
		</ScrollView>
	);
});
