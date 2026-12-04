import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { colors, radius, spacing, typography } from '../theme';
import { ErrorText } from '../ui/Field';
import { gnssAvailable, useGnssStatus } from './useGnssStatus';

const UNKNOWN = '-';

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
	tiles: { flexDirection: 'row', gap: spacing.sm },
	tile: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radius.md, backgroundColor: colors.chip },
	value: typography.label,
	good: { color: colors.green },
	label: typography.caption,
	systems: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
	system: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border },
	systemText: typography.small,
});

const Tile = ({ label, value, good }) => (
	<View style={styles.tile} accessible>
		<Text style={[styles.value, good && styles.good]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
		<Text style={styles.label} numberOfLines={1}>{label}</Text>
	</View>
);

// What the satellite receiver sees. The position itself comes from Android, which may also use network data, so this does not tell its source.
// Every part stays while there is nothing to report: a panel changing its height with each reading would be hard to use.
export const GnssDetails = ({ active }) => {
	const { formatNumber, t } = useI18n();
	const { status, hasPrecisePermission } = useGnssStatus(active);

	if (!active || !gnssAvailable) return null;

	const fixStatus = hasPrecisePermission ? t(status?.gpsFix ? 'mobile:location.gnss.fixAvailable' : 'mobile:location.gnss.fixPending') : UNKNOWN;
	const count = status ? t('mobile:location.gnss.countValue', { used: status.used, visible: status.visible }) : UNKNOWN;
	const signal = status?.signal != null ? `${formatNumber(Math.round(status.signal))} dB-Hz` : UNKNOWN;
	const systems = Object.entries(status?.systems ?? {}).map(([name, total]) => `${name} ${total}`);

	return (
		<View style={styles.root}>
			<View style={styles.tiles}>
				<Tile label={t('mobile:location.gnss.fixStatus')} value={fixStatus} good={status?.gpsFix} />
				<Tile label={t('mobile:location.gnss.count')} value={count} />
				<Tile label={t('mobile:location.gnss.signal')} value={signal} />
			</View>
			<View style={styles.systems}>
				{(systems.length ? systems : [UNKNOWN]).map(system => <View key={system} style={styles.system}><Text style={styles.systemText}>{system}</Text></View>)}
			</View>
			{hasPrecisePermission === false && <ErrorText>{t('mobile:location.gnss.precisePermissionRequired')}</ErrorText>}
		</View>
	);
};
