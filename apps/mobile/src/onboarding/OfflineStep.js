import { useEffect, useMemo, useState } from 'react';
import { planAreasAround } from '@meshcore-map/core/home-location';
import { formatBytes } from '@meshcore-map/core/node-utils';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { detailLevel, OFFLINE_DOWNLOAD } from '@meshcore-map/core/offline-areas';
import { useI18n } from '../i18n';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useSettings } from '../state/SettingsContext';
import { colors } from '../theme';
import { Button } from '../ui/Button';
import { Option } from '../ui/Choice';
import { ErrorText, Hint } from '../ui/Field';
import { ProgressBar } from '../ui/ProgressBar';
import { freeSpace } from './freeSpace';
import { Facts, InfoCard, InfoRow } from './parts';
import { StepLayout } from './StepLayout';

// OpenFreeMap requires the user to start the download. Canceling removes the incomplete area.
export const OfflineStep = ({ progress, nextLabel, onNext, onPreviewArea }) => {
	const { formatNumber, t } = useI18n();
	const { settings } = useSettings();
	const { areas, start, resume, remove } = useOfflineAreas();
	const download = useOfflineDownload();
	const plans = useMemo(() => planAreasAround(settings.location), [settings.location]);
	const [radius, setRadius] = useState(() => plans[0]?.radiusKm);
	const plan = plans.find(item => item.radiusKm === radius) ?? plans[0];
	const saved = download ? null : areas.find(area => area.complete) ?? null;
	const unfinished = download || saved ? null : areas.find(area => !area.complete) ?? null;
	const overLimit = unfinished !== null && unfinished.bytes > OFFLINE_DOWNLOAD.maxBytes;
	// An area being downloaded or already on the phone keeps its own frame, whatever the plan says by now.
	const framed = (download ?? saved ?? unfinished ?? plan)?.bounds ?? null;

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
					<InfoRow icon="layers" title={download.id ? t('mobile:offlineAreas.notice', { name: download.name, percent: Math.floor(download.percent) }) : t('mobile:offlineAreas.preparing')} />
					<ProgressBar percent={download.percent} />
					<Hint>{t('mobile:onboarding.offline.received', { size: formatBytes(download.bytes) })}</Hint>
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

		return (
			<>
				{plans.map(item => (
					<Option
						key={item.radiusKm}
						label={t('mobile:onboarding.offline.radius', { radius: item.radiusKm })}
						info={t(`mobile:offlineAreas.detail.${detailLevel(item.maxZoom)}`)}
						detail={t('mobile:offlineAreas.size', { size: `~${toMegabytes(item.bytes)}` })}
						selected={item === plan}
						onPress={() => setRadius(item.radiusKm)}
					/>
				))}
				{plan && (
					<Facts rows={[
						[t('mobile:onboarding.facts.area'), t('mobile:onboarding.facts.areaSize', { side: plan.radiusKm * 2 })],
						[t('mobile:onboarding.facts.tiles'), formatNumber(plan.tiles)],
						[t('mobile:onboarding.facts.limit'), t('mobile:offlineAreas.size', { size: toMegabytes(OFFLINE_DOWNLOAD.maxBytes) })],
						[t('mobile:onboarding.facts.free'), freeSpace()],
					]} />
				)}
				<Hint>{t('mobile:onboarding.offline.note')}</Hint>
			</>
		);
	};

	return (
		<StepLayout progress={progress} icon="layers" title={t('mobile:onboarding.offline.title')} text={t('mobile:onboarding.offline.text')} footer={renderFooter()}>
			{renderContent()}
		</StepLayout>
	);
};
