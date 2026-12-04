import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { spacing } from '../theme';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { formatPosition } from './formatPosition';
import { GnssDetails } from './GnssDetails';
import { LocationBadge } from './LocationBadge';
import { LocationFeedback } from './LocationFeedback';
import { useLocationRequest } from './useLocationRequest';

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
});

// position: the place as it is followed right now, which may be ahead of the saved one.
export const LocationSettings = ({ position, onPickOnMap, onLocated }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const { busy, problem, fix, request, cancel } = useLocationRequest();
	const { location } = settings;
	const shown = location && (position ?? location);

	const readDevice = async () => {
		const result = await request();
		// With only the approximate location the panel stays, to say how to get the precise one.
		if (result && !result.approximateOnly) onLocated?.(result.position);
	};

	const remove = () => {
		cancel();
		update({ location: null });
	};

	const pickOnMap = () => {
		cancel();
		onPickOnMap();
	};

	return (
		<View style={styles.root}>
			{shown && <LocationBadge position={shown} />}
			<Hint>{shown ? formatPosition(shown) : t('mobile:location.state.none')}</Hint>
			<LocationFeedback busy={busy} fix={fix} problem={problem} />
			<GnssDetails active={busy || location?.source === 'gps'} />
			<Button variant="secondary" icon="locate" label={t(busy ? 'mobile:location.locating' : 'mobile:location.useDevice')} disabled={busy} onPress={readDevice} />
			<Button variant="secondary" icon="map-pin" label={t('mobile:location.pickOnMap')} onPress={pickOnMap} />
			{location && <Button variant="ghost" label={t('mobile:location.remove')} onPress={remove} />}
			<Hint>{t('mobile:location.privacy')}</Hint>
		</View>
	);
};
