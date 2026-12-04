import { isPrecise } from '@meshcore-map/core/location-search';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { formatPosition } from '../location/formatPosition';
import { GnssDetails } from '../location/GnssDetails';
import { LocationBadge } from '../location/LocationBadge';
import { LocationFeedback } from '../location/LocationFeedback';
import { useLocationRequest } from '../location/useLocationRequest';
import { useSettings } from '../state/SettingsContext';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { InfoCard, InfoRow } from './parts';
import { StepLayout } from './StepLayout';

const USES = [
	{ id: 'map', icon: 'map-pin' },
	{ id: 'offline', icon: 'layers' },
	{ id: 'nodes', icon: 'repeater-plain' },
].filter(({ id }) => id !== 'offline' || canDownloadAreas);

export const LocationStep = ({ progress, position, nextLabel, onPickOnMap, onNext }) => {
	const { t } = useI18n();
	const { settings } = useSettings();
	const { busy, problem, fix, request, cancel } = useLocationRequest();
	const { location } = settings;
	const shown = location && (position ?? location);
	const rough = shown?.source === 'gps' && !isPrecise(shown);
	// Choosing a point on the map or skipping cancels the device location search.
	const pickOnMap = () => {
		cancel();
		onPickOnMap();
	};
	const skip = () => {
		cancel();
		onNext();
	};
	const deviceLabel = () => {
		if (busy) return t('mobile:location.locating');

		return t(problem ? 'mobile:onboarding.location.retry' : 'mobile:onboarding.location.allow');
	};

	const footer = location ? (
		<>
			<Button label={nextLabel} disabled={busy} onPress={onNext} />
			{location.source === 'manual' && <Button variant="secondary" icon="locate" label={t(busy ? 'mobile:location.locating' : 'mobile:location.useDevice')} disabled={busy} onPress={request} />}
			<Button variant="ghost" icon="map-pin" label={t('mobile:location.pickOnMap')} onPress={pickOnMap} />
		</>
	) : (
		<>
			<Button icon="locate" label={deviceLabel()} disabled={busy} onPress={request} />
			<Button variant="secondary" icon="map-pin" label={t('mobile:location.pickOnMap')} onPress={pickOnMap} />
			<Button variant="ghost" label={t('mobile:onboarding.skip')} onPress={skip} />
		</>
	);

	return (
		<StepLayout progress={progress} icon="locate" title={t('mobile:onboarding.location.title')} text={location ? null : t('mobile:onboarding.location.text')} footer={footer}>
			{location && (
				<InfoCard>
					<InfoRow icon={rough ? 'warning' : 'check'} title={t(`mobile:onboarding.location.set.${rough ? 'rough' : shown.source}`)} info={formatPosition(shown)} />
					<LocationBadge position={shown} />
					<GnssDetails active={location.source === 'gps'} />
				</InfoCard>
			)}
			{!location && (
				<InfoCard>
					{USES.map(({ id, icon }) => <InfoRow key={id} icon={icon} title={t(`mobile:onboarding.location.uses.${id}.title`)} info={t(`mobile:onboarding.location.uses.${id}.info`)} />)}
				</InfoCard>
			)}
			{rough && !busy && !problem && <Hint>{t('mobile:onboarding.location.roughHint')}</Hint>}
			<LocationFeedback busy={busy} fix={fix} problem={problem} />
			{busy && !location && <GnssDetails active />}
			<Hint>{t('mobile:location.privacy')}</Hint>
		</StepLayout>
	);
};
