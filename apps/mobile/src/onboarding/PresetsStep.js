import { refreshRadioPresets, useRadioPresetsState } from '../data/radioPresets';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { InfoCard, InfoRow } from './parts';
import { StepLayout } from './StepLayout';

const USES = [
	{ id: 'node', icon: 'repeater-plain' },
	{ id: 'coverage', icon: 'coverage' },
];

// The radio presets come by themselves, being small; this step tells whether they are on the phone and offers another try if they did not arrive. The
// user is never held here: the app keeps trying after the setup.
export const PresetsStep = ({ progress, nextLabel, onNext }) => {
	const { formatNumber, t } = useI18n();
	const { presets, syncing } = useRadioPresetsState();
	const count = presets?.length ?? 0;
	const pending = !count && (syncing || presets === null);
	const state = count ? 'ready' : pending ? 'pending' : 'failed';

	const footer = count ? <Button label={nextLabel} onPress={onNext} /> : (
		<>
			<Button label={t(pending ? 'mobile:presets.downloading' : 'mobile:loading.retry')} disabled={pending} onPress={() => void refreshRadioPresets()} />
			<Button variant="ghost" label={t('mobile:onboarding.presets.later')} onPress={onNext} />
		</>
	);

	const status = {
		ready: { icon: 'check', title: t('mobile:presets.count', { count: formatNumber(count) }), info: t('mobile:presets.offline') },
		pending: { icon: 'info', title: t('mobile:presets.downloading') },
		failed: { icon: 'warning', title: t('mobile:presets.missing'), info: t('mobile:onboarding.presets.failed') },
	}[state];

	return (
		<StepLayout progress={progress} icon="coverage" title={t('mobile:presets.title')} text={t('mobile:onboarding.presets.text')} footer={footer}>
			<InfoCard>
				<InfoRow {...status} />
			</InfoCard>
			<InfoCard>
				{USES.map(({ id, icon }) => <InfoRow key={id} icon={icon} title={t(`mobile:onboarding.presets.uses.${id}.title`)} info={t(`mobile:onboarding.presets.uses.${id}.info`)} />)}
			</InfoCard>
		</StepLayout>
	);
};
