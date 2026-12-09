import { useEffect, useMemo, useState } from 'react';
import { planAreasAround } from '@meshcore-map/core/home-location';
import { formatBytes } from '@meshcore-map/core/node-utils';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { detailLevel, OFFLINE_DOWNLOAD, reachesSizeLimit } from '@meshcore-map/core/offline-areas';
import { useI18n } from '../i18n';
import { LocationFeedback } from '../location/LocationFeedback';
import { useLocationRequest } from '../location/useLocationRequest';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useSettings } from '../state/SettingsContext';
import { colors } from '../theme';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { ErrorText, Hint } from '../ui/Field';
import { ProgressBar } from '../ui/ProgressBar';
import { freeSpace } from './freeSpace';
import { Facts, InfoCard, InfoRow } from './parts';
import { StepLayout } from './StepLayout';

// OpenFreeMap requires the user to start the download. Canceling removes the incomplete area.
export const OfflineStep = ({ progress, nextLabel, onNext, onPickOnMap, onPreviewArea }) => {
	const { t } = useI18n();
	const { settings } = useSettings();
	const { areas, start, resume, remove } = useOfflineAreas();
	const download = useOfflineDownload();
	// Reading it is a native call, so it is repeated only when the saved areas change.
	const [free, setFree] = useState(freeSpace);
	const { busy, problem, fix, request, cancel } = useLocationRequest();
	const plans = useMemo(() => settings.location ? planAreasAround(settings.location) : [], [settings.location]);
	const [radius, setRadius] = useState(() => plans[0]?.radiusKm);
	const plan = plans.find(item => item.radiusKm === radius) ?? plans[0];
	const saved = download ? null : areas.find(area => area.complete) ?? null;
	const finished = Boolean(saved) && progress.index === progress.count - 1;
	const unfinished = download || saved ? null : areas.find(area => !area.complete) ?? null;
	const overLimit = unfinished !== null && reachesSizeLimit(unfinished.bytes);
	// An area being downloaded or already on the phone keeps its own frame, whatever the plan says by now.
	const framed = (download ?? saved ?? unfinished ?? plan)?.bounds ?? null;
	// The area offered here lies around the user, who may have left the place unset on the way.
	const needsLocation = !settings.location && !download && !saved && !unfinished;

	useEffect(() => setFree(freeSpace()), [areas]);

	useEffect(() => {
		onPreviewArea(framed);

		return () => onPreviewArea(null);
	}, [framed, onPreviewArea]);

	const startDownload = () => void start({ name: t('onboarding:offline.areaName'), bounds: plan.bounds, maxZoom: plan.maxZoom });

	const renderFooter = () => {
		if (download) {
			return (
				<>
					<Button label={nextLabel} disabled onPress={onNext} />
					<Button variant="ghost" label={t('mobile:nodeData.cancel')} disabled={!download.id} onPress={() => remove(download.id)} />
				</>
			);
		}

		if (saved) return <Button label={finished ? t('onboarding:offline.finished') : nextLabel} onPress={onNext} />;

		if (unfinished) {
			return (
				<>
					{!overLimit && <Button label={t('offlineAreas:resume')} onPress={() => resume(unfinished)} />}
					<Button variant="secondary" label={t('offlineAreas:delete')} onPress={() => remove(unfinished.id)} />
					<Button variant="ghost" label={t('onboarding:skip')} onPress={onNext} />
				</>
			);
		}

		if (needsLocation) {
			return (
				<>
					<Button icon="locate" label={t(busy ? 'location:locating' : 'onboarding:location.allow')} disabled={busy} onPress={request} />
					<Button variant="secondary" icon="map-pin" label={t('location:pickOnMap')} onPress={() => {
						cancel();
						onPickOnMap();
					}} />
					<Button variant="ghost" label={t('onboarding:skip')} onPress={onNext} />
				</>
			);
		}

		return (
			<>
				{plan && <Button label={t('onboarding:offline.download', { size: toMegabytes(plan.bytes) })} onPress={startDownload} />}
				<Button variant="ghost" label={t('onboarding:skip')} onPress={onNext} />
			</>
		);
	};

	const renderContent = () => {
		if (download) {
			return (
				<InfoCard>
					<InfoRow icon="download" title={download.id ? download.name : t('offlineAreas:preparing')} info={`${Math.floor(download.percent)}% · ${t('onboarding:offline.received', { size: formatBytes(download.bytes) })}`} />
					<ProgressBar percent={download.percent} />
					{download.stalled && <Hint style={{ color: colors.amber }}>{t('offlineAreas:waiting')}</Hint>}
					<Hint>{t('offlineAreas:keepOpen')}</Hint>
				</InfoCard>
			);
		}

		if (saved) {
			return (
				<InfoCard>
					<InfoRow icon="check" title={t('onboarding:offline.saved')} info={t('onboarding:offline.savedInfo')} />
				</InfoCard>
			);
		}

		if (unfinished) {
			return (
				<InfoCard>
					<InfoRow icon="warning" title={unfinished.name} info={t('offlineAreas:incomplete', { percent: Math.floor(unfinished.percent) })} />
					{overLimit && <ErrorText>{t('offlineAreas:overLimit', { limit: toMegabytes(OFFLINE_DOWNLOAD.maxBytes) })}</ErrorText>}
				</InfoCard>
			);
		}

		if (needsLocation) {
			return (
				<>
					<InfoCard>
						<InfoRow icon="map-pin" title={t('location:state.none')} info={t('onboarding:offline.needsLocation')} />
					</InfoCard>
					<LocationFeedback busy={busy} fix={fix} problem={problem} />
				</>
			);
		}

		return (
			<>
				{plan && (
					<>
						<SegmentedControl
							value={plan.radiusKm}
							onChange={setRadius}
							options={plans.map(item => ({ value: item.radiusKm, label: t('onboarding:offline.radius', { radius: item.radiusKm }) }))}
						/>
						<Facts rows={[
							[t('onboarding:facts.detail'), t(`offlineAreas:detail.${detailLevel(plan.maxZoom)}`)],
							[t('onboarding:facts.area'), t('onboarding:facts.areaSize', { side: plan.radiusKm * 2 })],
							[t('onboarding:facts.free'), free],
						]} />
					</>
				)}
				<Hint>{t('onboarding:offline.note')}</Hint>
			</>
		);
	};

	return (
		<StepLayout progress={progress} title={t('onboarding:offline.title')} text={t('onboarding:offline.text')} footer={renderFooter()}>
			{renderContent()}
		</StepLayout>
	);
};
