import { Platform, StyleSheet, Text, View } from 'react-native';
import { Button } from '@mobile/ui/Button';
import { Touchable } from '@mobile/ui/Touchable';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { colors, MIN_TOUCH, spacing, typography } from '../theme';
import { ActionRow } from '../ui/Layout';
import { Hint } from '../ui/Field';
import { Collapsible } from '../ui/Section';
import { GnssDetails } from './GnssDetails';
import { LocationSummary } from './LocationBadge';
import { LocationFeedback } from './LocationFeedback';
import { useLocationRequest } from './useLocationRequest';

const styles = StyleSheet.create({
	root: { gap: spacing.md },
	remove: { minHeight: MIN_TOUCH, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
	removeText: { ...typography.action, color: colors.redBright },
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
			{shown ? <LocationSummary position={shown} /> : <Hint>{t('location:state.none')}</Hint>}
			<LocationFeedback busy={busy} fix={fix} problem={problem} />
			<GnssDetails active={busy || location?.source === 'gps'} />
			<ActionRow>
				<Button grow variant="secondary" icon="locate" label={t(busy ? 'location:searchingShort' : 'location:fromDevice')} disabled={busy} onPress={readDevice} />
				<Button grow variant="secondary" icon="map-pin" label={t('location:onMap')} onPress={pickOnMap} />
			</ActionRow>
			<Collapsible id="location.about" title={t('location:about')}>
				<Hint>{t('location:privacy')}</Hint>
				{Platform.OS === 'android' && <Hint>{t('location:gnss.note')}</Hint>}
			</Collapsible>
			{location && (
				<Touchable style={styles.remove} onPress={remove}>
					<Text style={styles.removeText}>{t('location:remove')}</Text>
				</Touchable>
			)}
		</View>
	);
};
