import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { NODES_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useSettings } from '../state/SettingsContext';
import { typography } from '../theme';
import { Button } from '../ui/Button';
import { ErrorText, Hint } from '../ui/Field';
import { ProgressBar } from '../ui/ProgressBar';
import { freeSpace } from './freeSpace';
import { NodeSummary } from './NodeSummary';
import { Facts, InfoCard } from './parts';
import { RegionPicker } from './RegionPicker';
import { StepLayout } from './StepLayout';
import { useRegionSizes } from './useRegionSizes';

const MINUTE_MS = 60 * 1000;

const styles = StyleSheet.create({
	source: { ...typography.caption, textAlign: 'center' },
});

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
		<StepLayout progress={progress} icon="list" iconBeside title={t('mobile:onboarding.nodes.title')} text={t(offerRegion ? 'mobile:onboarding.region.text' : 'mobile:onboarding.nodes.text')} footer={renderFooter()}>
			{offerRegion && <RegionPicker region={region} disabled={busy} onChange={scope => update({ region: scope })} />}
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
					[t('mobile:onboarding.facts.transfer'), sizes[region].transfer],
					[t('mobile:onboarding.facts.stored'), sizes[region].stored],
					[t('mobile:onboarding.facts.refresh'), t('mobile:onboarding.facts.refreshEvery', { minutes: NODES_MAX_AGE_MS[region] / MINUTE_MS })],
					[t('mobile:onboarding.facts.free'), free],
				]} />
			)}
			<Hint style={styles.source}>{t('mobile:onboarding.nodes.source')}</Hint>
		</StepLayout>
	);
};
