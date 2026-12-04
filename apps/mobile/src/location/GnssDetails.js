import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { Hint } from '../ui/Field';
import { ValueRow } from '../ui/Layout';
import { gnssAvailable, useGnssStatus } from './useGnssStatus';

const styles = StyleSheet.create({
	root: { gap: spacing.xs },
});

// Show the satellite receiver's status independently of the app's location estimate.
export const GnssDetails = ({ active }) => {
	const { formatNumber, t } = useI18n();
	const status = useGnssStatus(active);

	if (!active || !gnssAvailable) return null;
	if (!status) return <Hint>{t('mobile:location.gnss.waiting')}</Hint>;

	const systems = Object.entries(status.systems).map(([name, count]) => `${name} ${count}`).join(', ');

	return (
		<View style={styles.root}>
			<ValueRow label={t('mobile:location.gnss.fixStatus')} value={t(status.gpsFix ? 'mobile:location.gnss.fixAvailable' : 'mobile:location.gnss.fixPending')} />
			<ValueRow label={t('mobile:location.gnss.count')} value={t('mobile:location.gnss.countValue', { used: status.used, visible: status.visible })} />
			{status.signal != null && <ValueRow label={t('mobile:location.gnss.signal')} value={`${formatNumber(Math.round(status.signal))} dB-Hz`} />}
			{systems !== '' && <Hint>{t('mobile:location.gnss.systems', { systems })}</Hint>}
		</View>
	);
};
