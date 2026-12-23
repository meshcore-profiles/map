import { Button } from '@mobile/ui/Button';
import { refreshRadioPresets, useRadioPresetsState } from '../data/radioPresets';
import { useI18n } from '../i18n';
import { InfoCard, InfoRow } from './parts';

// The user is never held here: the app keeps trying after the setup.
export const PresetsStatus = () => {
	const { formatNumber, t } = useI18n();
	const { presets, syncing } = useRadioPresetsState();
	const count = presets?.length ?? 0;
	const pending = !count && (syncing || presets === null);
	const state = count ? 'ready' : pending ? 'pending' : 'failed';

	const status = {
		ready: { icon: 'check', title: t('mobile:presets.count', { presets: formatNumber(count) }), info: t('mobile:presets.offline') },
		pending: { icon: 'info', title: t('mobile:presets.downloading') },
		failed: { icon: 'warning', title: t('mobile:presets.missing'), info: t('onboarding:presets.failed') },
	}[state];

	return (
		<InfoCard>
			<InfoRow {...status} />
			{state === 'failed' && <Button variant="secondary" label={t('common:retry')} onPress={() => void refreshRadioPresets()} />}
		</InfoCard>
	);
};
