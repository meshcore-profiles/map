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

	const startDownload = () => void start({ name: t('mobile:onboarding.offline.areaName'), bounds: plan.bounds, maxZoom: plan.maxZoom });

	const renderFooter = () => {
		if (download) {
			return (
				<>
					<Button label={nextLabel} disabled onPress={onNext} />
					<Button variant="ghost" label={t('mobile:nodeData.cancel')} disabled={!download.id} onPress={() => remove(download.id)} />
				</>
			);
		}

		if (saved) return <Button label={nextLabel} onPress={onNext} />;

		if (unfinished) {
			return (
				<>
					{!overLimit && <Button label={t('mobile:offlineAreas.resume')} onPress={() => resume(unfinished)} />}
					<Button variant="secondary" label={t('mobile:offlineAreas.delete')} onPress={() => remove(unfinished.id)} />
					<Button variant="ghost" label={t('mobile:onboarding.skip')} onPress={onNext} />
				</>
			);
		}

		if (needsLocation) {
			return (
				<>
					<Button icon="locate" label={t(busy ? 'mobile:location.locating' : 'mobile:onboarding.location.allow')} disabled={busy} onPress={request} />
					<Button variant="secondary" icon="map-pin" label={t('mobile:location.pickOnMap')} onPress={() => {
						cancel();
						onPickOnMap();
					}} />
					<Button variant="ghost" label={t('mobile:onboarding.skip')} onPress={onNext} />
				</>
			);
		}

		return (
			<>
				{plan && <Button label={t('mobile:onboarding.offline.download', { size: toMegabytes(plan.bytes) })} onPress={startDownload} />}
				<Button variant="ghost" label={t('mobile:onboarding.skip')} onPress={onNext} />
			</>
		);
	};

	const renderContent = () => {
		if (download) {
			return (
				<InfoCard>
					<InfoRow icon="download" title={download.id ? download.name : t('mobile:offlineAreas.preparing')} info={`${Math.floor(download.percent)}% · ${t('mobile:onboarding.offline.received', { size: formatBytes(download.bytes) })}`} />
					<ProgressBar percent={download.percent} />
					{download.stalled && <Hint style={{ color: colors.amber }}>{t('mobile:offlineAreas.waiting')}</Hint>}
					<Hint>{t('mobile:offlineAreas.keepOpen')}</Hint>
				</InfoCard>
			);
		}

		if (saved) {
			return (
				<InfoCard>
					<InfoRow icon="check" title={t('mobile:onboarding.offline.saved')} info={t('mobile:onboarding.offline.savedInfo')} />
				</InfoCard>
			);
		}

		if (unfinished) {
			return (
				<InfoCard>
					<InfoRow icon="warning" title={unfinished.name} info={t('mobile:offlineAreas.incomplete', { percent: Math.floor(unfinished.percent) })} />
					{overLimit && <ErrorText>{t('mobile:offlineAreas.overLimit', { limit: toMegabytes(OFFLINE_DOWNLOAD.maxBytes) })}</ErrorText>}
				</InfoCard>
			);
		}

		if (needsLocation) {
			return (
				<>
					<InfoCard>
						<InfoRow icon="map-pin" title={t('mobile:location.state.none')} info={t('mobile:onboarding.offline.needsLocation')} />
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
							options={plans.map(item => ({ value: item.radiusKm, label: t('mobile:onboarding.offline.radius', { radius: item.radiusKm }) }))}
						/>
						<Facts rows={[
							[t('mobile:onboarding.facts.detail'), t(`mobile:offlineAreas.detail.${detailLevel(plan.maxZoom)}`)],
							[t('mobile:onboarding.facts.area'), t('mobile:onboarding.facts.areaSize', { side: plan.radiusKm * 2 })],
							[t('mobile:onboarding.facts.free'), free],
						]} />
					</>
				)}
				<Hint>{t('mobile:onboarding.offline.note')}</Hint>
			</>
		);
	};

	return (
		<StepLayout progress={progress} title={t('mobile:onboarding.offline.title')} text={t('mobile:onboarding.offline.text')} footer={renderFooter()}>
			{renderContent()}
		</StepLayout>
	);
};
