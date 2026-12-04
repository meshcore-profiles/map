import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { Notice } from '../ui/Notice';

export const StatusBanner = () => {
	const { t } = useI18n();
	const { refresh, cancel, nodes } = useNodes();
	const { phase, progress, error } = useNodesStatus();

	if (phase === 'loading') return <Notice loading message={t('mobile:loading.reading')} />;

	if (phase === 'downloading') {
		return <Notice loading message={t('mobile:loading.downloading', { percent: progress })} progress={progress} action={{ label: t('common:cancel'), onPress: cancel }} />;
	}

	// With nodes on the map a failure is only worth a passing note (OfflineNotice).
	if (!error || nodes.length > 0) return null;

	return <Notice status="error" message={t(error.canceled ? 'mobile:loading.canceled' : 'mobile:loading.failed')} action={{ label: t('mobile:loading.retry'), onPress: () => refresh({ force: true }) }} />;
};
