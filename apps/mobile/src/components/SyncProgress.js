import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { ProgressBar } from '../ui/ProgressBar';

// The running synchronization of the nodes, inside a sheet.
export const SyncProgress = () => {
	const { t } = useI18n();
	const { sync } = useNodes();
	const status = useNodesStatus();

	if (status.phase !== 'downloading') return <Hint>{t('mobile:loading.reading')}</Hint>;

	return (
		<>
			<Hint>{t('mobile:loading.downloading', { percent: status.progress })}</Hint>
			<ProgressBar percent={status.progress} />
			<Button variant="secondary" label={t('common:cancel')} onPress={sync.cancel} />
		</>
	);
};
