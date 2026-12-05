import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { NEARBY_RADIUS_KM, summarizeNodes } from '@meshcore-map/core/node-summary';
import { NODE_IMAGES } from '../components/nodeImages';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { ValueRow } from '../ui/Layout';
import { Facts, InfoCard, InfoRow } from './parts';

const TYPES = [[2, 'filters:repeaters'], [1, 'filters:clients'], [3, 'filters:roomServers'], [4, 'filters:sensors']];

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
});

// What has just been downloaded: the nodes by type and, with a known location, the repeaters around the user.
export const NodeSummary = ({ byType, location }) => {
	const { formatNumber, t } = useI18n();
	const { counts, total, nearby, nearest } = useMemo(() => summarizeNodes(byType, location), [byType, location]);

	return (
		<View style={styles.root}>
			<Facts rows={[
				[t('mobile:onboarding.summary.total'), formatNumber(total)],
				...TYPES.map(([type, label]) => [t(label), formatNumber(counts[type])]),
			]} />
			{nearest && (
				<InfoCard>
					<InfoRow image={NODE_IMAGES[`repeater-${nearest.node.status}`]} title={nearest.node.adv_name} info={t('mobile:onboarding.summary.nearest')} />
					<ValueRow label={t('mobile:onboarding.summary.nearestDistance')} value={formatDistance(nearest.distance)} />
					<ValueRow label={t('mobile:onboarding.summary.nearby', { radius: NEARBY_RADIUS_KM })} value={formatNumber(nearby)} />
				</InfoCard>
			)}
		</View>
	);
};
