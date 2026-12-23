import { isPrecise } from '@meshcore-map/core/location-search';
import { Button } from '@mobile/ui/Button';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { formatPosition } from '../location/formatPosition';
import { GnssDetails } from '../location/GnssDetails';
import { LocationBadge } from '../location/LocationBadge';
import { LocationFeedback } from '../location/LocationFeedback';
import { useLocationRequest } from '../location/useLocationRequest';
import { useSettings } from '../state/SettingsContext';
import { Hint } from '../ui/Field';
import { InfoCard, InfoRow } from './parts';
import { StepLayout } from './StepLayout';

const USES = [
	{ id: 'map', icon: 'map-pin' },
	{ id: 'offline', icon: 'download' },
	{ id: 'nodes', icon: 'repeater-plain' },
].filter(({ id }) => id !== 'offline' || canDownloadAreas);

export const LocationStep = ({ progress, position, nextLabel, onPickOnMap, onNext }) => {
	const { t } = useI18n();
	const { settings } = useSettings();
	const { busy, problem, fix, request, cancel } = useLocationRequest();
	const { location } = settings;
	const shown = location && (position ?? location);
	const rough = shown?.source === 'gps' && !isPrecise(shown);
	const pickOnMap = () => {
		cancel();
		onPickOnMap();
	};
	const skip = () => {
		cancel();
		onNext();
	};
	const deviceLabel = () => {
		if (busy) return t('location:locating');

		return t(problem ? 'common:retry' : 'onboarding:location.allow');
	};

	const footer = location ? (
		<>
			<Button variant="ghost" icon="map-pin" label={t('location:pickOnMap')} onPress={pickOnMap} />
			{location.source === 'manual' && <Button variant="secondary" icon="locate" label={t(busy ? 'location:locating' : 'location:useDevice')} disabled={busy} onPress={request} />}
			<Button label={nextLabel} disabled={busy} onPress={onNext} />
		</>
	) : (
		<>
			<Button variant="ghost" label={t('onboarding:skip')} onPress={skip} />
			<Button variant="secondary" icon="map-pin" label={t('location:pickOnMap')} onPress={pickOnMap} />
			<Button icon="locate" label={deviceLabel()} disabled={busy} onPress={request} />
		</>
	);

	return (
		<StepLayout progress={progress} icon="locate" title={t('onboarding:location.title')} text={location ? null : t('onboarding:location.text')} footer={footer}>
			{location && (
				<InfoCard>
					<InfoRow icon={rough ? 'warning' : 'check'} title={t(`onboarding:location.set.${rough ? 'rough' : shown.source}`)} info={formatPosition(shown)} />
					<LocationBadge position={shown} />
				</InfoCard>
			)}
			{!location && (
				<InfoCard>
					{USES.map(({ id, icon }) => <InfoRow key={id} icon={icon} title={t(`onboarding:location.uses.${id}.title`)} info={t(`onboarding:location.uses.${id}.info`)} />)}
				</InfoCard>
			)}
			{rough && !busy && !problem && <Hint>{t('onboarding:location.roughHint')}</Hint>}
			<LocationFeedback busy={busy} fix={fix} problem={problem} />
			<GnssDetails active={busy || location?.source === 'gps'} />
			<Hint>{t('location:privacy')}</Hint>
		</StepLayout>
	);
};
