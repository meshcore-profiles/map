import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { NEARBY_RADIUS_KM, summarizeNodes } from '@meshcore-map/core/node-summary';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { Stat } from '../ui/Section';
import { Facts } from './parts';

const TYPES = [[2, 'filters:repeaters'], [1, 'filters:clients'], [3, 'filters:roomServers'], [4, 'filters:sensors']];

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

// What has just been downloaded: the nodes by type and, with a known location, the repeaters around the user.
export const NodeSummary = ({ byType, location }) => {
	const { formatNumber, t } = useI18n();
	const { counts, total, nearby, nearest } = useMemo(() => summarizeNodes(byType, location), [byType, location]);

	return (
		<View style={styles.root}>
			<View style={styles.grid}>
				<Stat label={t('mobile:onboarding.summary.total')} value={formatNumber(total)} />
				{TYPES.map(([type, label]) => <Stat key={type} label={t(label)} value={formatNumber(counts[type])} />)}
			</View>
			{nearest && (
				<Facts rows={[
					[t('mobile:onboarding.summary.nearby', { radius: NEARBY_RADIUS_KM }), formatNumber(nearby)],
					[t('mobile:onboarding.summary.nearest'), nearest.node.adv_name],
					[t('mobile:onboarding.summary.nearestDistance'), formatDistance(nearest.distance)],
				]} />
			)}
		</View>
	);
};
