import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NODE_TYPE_COLORS } from '@meshcore-map/core/colors';
import { formatDistance } from '@meshcore-map/core/geo';
import { NEARBY_RADIUS_KM, summarizeNodes } from '@meshcore-map/core/node-summary';
import { NODE_IMAGES } from '../components/nodeImages';
import { useI18n } from '../i18n';
import { card, colors, NODE_TYPE_ICONS, spacing, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { InfoCard, InfoRow } from './parts';

const TYPES = [[2, 'filters:nodeTypes.repeater'], [1, 'filters:nodeTypes.client'], [3, 'filters:nodeTypes.roomServer'], [4, 'filters:nodeTypes.sensor']];

const styles = StyleSheet.create({
	root: { gap: spacing.md },
	total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
	totalLabel: { ...typography.label, flexShrink: 1 },
	totalValue: typography.display,
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	tile: { ...card, paddingVertical: spacing.sm, backgroundColor: `${colors.text}0f`, borderWidth: 1, borderColor: `${colors.text}14`, flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	words: { flex: 1 },
	value: { ...typography.label, lineHeight: 20, includeFontPadding: false },
	label: { ...typography.caption, lineHeight: 16, includeFontPadding: false },
});

// A number with what it counts, a few of them side by side. A faint light layer, neither the accent (that marks a selected choice) nor a dark track.
const Tile = ({ icon, color, value, label }) => (
	<View style={styles.tile} accessible>
		{icon && <Icon name={icon} size={22} color={color} />}
		<View style={styles.words}>
			<Text style={styles.value}>{value}</Text>
			<Text style={styles.label}>{label}</Text>
		</View>
	</View>
);

// What has just been downloaded: the nodes by type and, with a known location, the repeaters around the user.
export const NodeSummary = ({ byType, location }) => {
	const { formatNumber, t } = useI18n();
	const { counts, total, nearby, nearest } = useMemo(() => summarizeNodes(byType, location), [byType, location]);

	return (
		<View style={styles.root}>
			<InfoCard>
				<View style={styles.total} accessible>
					<Text style={styles.totalLabel}>{t('onboarding:summary.total')}</Text>
					<Text style={styles.totalValue}>{formatNumber(total)}</Text>
				</View>
				<View style={styles.grid}>
					{TYPES.map(([type, label]) => <Tile key={type} icon={NODE_TYPE_ICONS[type]} color={NODE_TYPE_COLORS[type]} value={formatNumber(counts[type])} label={t(label)} />)}
				</View>
			</InfoCard>
			{nearest && (
				<InfoCard>
					<InfoRow image={NODE_IMAGES[`repeater-${nearest.node.status}`]} title={nearest.node.adv_name} info={t('onboarding:summary.nearest')} />
					<View style={styles.grid}>
						<Tile value={formatDistance(nearest.distance)} label={t('onboarding:summary.nearestDistance')} />
						<Tile value={formatNumber(nearby)} label={t('onboarding:summary.nearby', { radius: NEARBY_RADIUS_KM })} />
					</View>
				</InfoCard>
			)}
		</View>
	);
};
