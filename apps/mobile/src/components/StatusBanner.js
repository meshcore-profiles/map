import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useRegionSwitch } from '../state/useRegionSwitch';
import { Notice } from '../ui/Notice';
import { SwipeUpDismiss } from '../ui/SwipeUpDismiss';

// What the node synchronization has to say for as long as it lasts, apart from the progress of a download (NodesNotice).
export const StatusBanner = () => {
	const { t } = useI18n();
	const { nodes, sync, refresh } = useNodes();
	const status = useNodesStatus();
	const switchRegion = useRegionSwitch();

	if (status.phase === 'reading') return <Notice loading message={t('mobile:loading.reading')} />;

	if (status.phase !== 'failed') return null;

	const retry = { label: t('mobile:loading.retry'), onPress: () => status.switching ? switchRegion(status.region, { confirmed: true }) : refresh() };
	if (nodes.length === 0) return <Notice status="error" message={t(status.canceled ? 'mobile:loading.canceled' : 'mobile:loading.failed')} action={retry} />;

	// With the current nodes on the map a failed refresh is only worth a passing note (NodesNotice); a failed change of region can be retried.
	if (!status.switching) return null;

	return (
		<SwipeUpDismiss onDismissed={sync.abandonSwitch}>
			<Notice status="error" message={t('mobile:loading.switchFailed')} action={retry} />
		</SwipeUpDismiss>
	);
};
