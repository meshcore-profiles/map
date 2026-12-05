import { useState } from 'react';
import { NODES_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useSettings } from '../state/SettingsContext';
import { Button } from '../ui/Button';
import { Option } from '../ui/Choice';
import { ErrorText, Hint } from '../ui/Field';
import { ProgressBar } from '../ui/ProgressBar';
import { freeSpace } from './freeSpace';
import { NodeSummary } from './NodeSummary';
import { clear, Facts, InfoCard, Surface } from './parts';
import { StepLayout } from './StepLayout';
import { REGIONS, useRegionSizes } from './useRegionSizes';

const MINUTE_MS = 60 * 1000;

// The user can continue without nodes after a failed or canceled download.
export const NodesStep = ({ progress, offerRegion, nextLabel, onNext }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const { region: shown, byType, sync } = useNodes();
	const status = useNodesStatus();
	const sizes = useRegionSizes();
	// Reading it is a native call, too costly to repeat on every step of the progress.
	const [free, setFree] = useState(freeSpace);
	const { region } = settings;

	const busy = isSyncing(status) && status.region === region;
	const ready = shown === region && !busy;
	// With a copy already on the phone a failed refresh takes nothing away, so the step goes on as ready.
	const failed = !ready && status.phase === 'failed' && status.region === region;
	const download = () => void sync.sync(region).then(() => setFree(freeSpace()));

	const renderFooter = () => {
		if (ready) return <Button label={nextLabel} onPress={onNext} />;

		if (busy) {
			return (
				<>
					<Button label={nextLabel} disabled onPress={onNext} />
					<Button variant="ghost" label={t('mobile:nodeData.cancel')} onPress={sync.cancel} />
				</>
			);
		}

		return (
			<>
				<Button label={t(failed ? 'mobile:loading.retry' : 'mobile:onboarding.nodes.download')} onPress={download} />
				{failed && <Button variant="ghost" label={t('mobile:onboarding.nodes.later')} onPress={onNext} />}
			</>
		);
	};

	const stage = () => {
		if (status.phase === 'reading') return t('mobile:loading.reading');

		return t(status.processing ? 'mobile:loading.processing' : 'mobile:loading.downloading', { percent: status.progress ?? 0 });
	};

	return (
		<StepLayout progress={progress} icon="repeater-plain" iconBeside title={t('mobile:onboarding.nodes.title')} text={t(offerRegion ? 'mobile:onboarding.region.text' : 'mobile:onboarding.nodes.text')} footer={renderFooter()}>
			{offerRegion && REGIONS.map(scope => (
				<Surface key={scope}>
					<Option
						style={clear}
						label={t(`mobile:onboarding.region.${scope}.title`)}
						info={t(`mobile:onboarding.region.${scope}.info`)}
						detail={t('mobile:onboarding.region.sizes', sizes[scope])}
						selected={scope === region}
						disabled={busy}
						onPress={() => update({ region: scope })}
					/>
				</Surface>
			))}
			{busy && (
				<InfoCard>
					<ProgressBar percent={status.progress ?? 0} />
					<Hint>{stage()}</Hint>
				</InfoCard>
			)}
			{failed && <ErrorText>{t(status.canceled ? 'mobile:loading.canceled' : 'mobile:loading.failed')}</ErrorText>}
			{failed && <Hint>{t('mobile:onboarding.nodes.laterHint')}</Hint>}
			{ready ? <NodeSummary byType={byType} location={settings.location} /> : (
				<Facts rows={[
					[t('mobile:onboarding.facts.transfer'), offerRegion ? null : sizes[region].transfer],
					[t('mobile:onboarding.facts.stored'), offerRegion ? null : sizes[region].stored],
					[t('mobile:onboarding.facts.refresh'), t('mobile:onboarding.facts.refreshEvery', { minutes: NODES_MAX_AGE_MS[region] / MINUTE_MS })],
					[t('mobile:onboarding.facts.free'), free],
				]} />
			)}
			{offerRegion && <Hint>{t('mobile:onboarding.region.note')}</Hint>}
			<Hint>{t('mobile:onboarding.nodes.source')}</Hint>
		</StepLayout>
	);
};
