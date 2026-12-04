import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { Hint } from '../ui/Field';
import { ValueRow } from '../ui/Layout';
import { gnssAvailable, useGnssStatus } from './useGnssStatus';

const UNKNOWN = '-';

const styles = StyleSheet.create({
	root: { gap: spacing.xs },
});

// What the satellite receiver sees. The position itself comes from Android, which may also use network data, so this does not tell its source.
// Every row stays while there is nothing to report: a panel changing its height with each reading would be hard to use.
export const GnssDetails = ({ active }) => {
	const { formatNumber, t } = useI18n();
	const { status, hasPrecisePermission } = useGnssStatus(active);

	if (!active || !gnssAvailable) return null;

	let fixStatus = UNKNOWN;
	if (hasPrecisePermission === false) fixStatus = t('mobile:location.gnss.precisePermissionRequired');
	else if (hasPrecisePermission) fixStatus = t(status?.gpsFix ? 'mobile:location.gnss.fixAvailable' : 'mobile:location.gnss.fixPending');

	const count = status ? t('mobile:location.gnss.countValue', { used: status.used, visible: status.visible }) : UNKNOWN;
	const signal = status?.signal != null ? `${formatNumber(Math.round(status.signal))} dB-Hz` : UNKNOWN;
	const systems = Object.entries(status?.systems ?? {}).map(([name, total]) => `${name} ${total}`).join(', ');

	return (
		<View style={styles.root}>
			<ValueRow label={t('mobile:location.gnss.fixStatus')} value={fixStatus} />
			<ValueRow label={t('mobile:location.gnss.count')} value={count} />
			<ValueRow label={t('mobile:location.gnss.signal')} value={signal} />
			<Hint>{t('mobile:location.gnss.systems', { systems: systems || UNKNOWN })}</Hint>
			<Hint>{t('mobile:location.gnss.note')}</Hint>
		</View>
	);
};
