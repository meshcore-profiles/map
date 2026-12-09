import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { haptics } from '../ui/haptics';
import { useToastControls } from '../ui/Toast';

// The toasts of a node synchronization: the progress of a download, followed in place, and how it ended. A refresh the app started by itself runs
// silently behind the shown nodes. It stays mounted for the whole screen.
export const NodesNotice = () => {
	const { t } = useI18n();
	const { region, nodes } = useNodes();
	const status = useNodesStatus();
	const { show, update, dismiss } = useToastControls();
	const reported = useRef(null);
	const progressToast = useRef(null);
	const hasNodes = nodes.length > 0;

	useEffect(() => {
		if (reported.current === status) return;

		reported.current = status;
		if (status.phase === 'downloading' && (status.manual || region !== status.region)) {
			const stage = status.processing ? 'processing' : status.update ? 'updating' : 'downloading';
			const message = t(`mobile:loading.${stage}`, { percent: status.progress });
			if (progressToast.current === null) {
				progressToast.current = show(message, { status: 'info', group: 'nodes', duration: Infinity, loading: true, progress: status.progress });
			} else {
				update(progressToast.current, { message, progress: status.progress });
			}

			return;
		}

		if (progressToast.current !== null) {
			dismiss(progressToast.current);
			progressToast.current = null;
		}

		if (status.loaded !== undefined) {
			haptics.success();
			show(t(status.update ? 'mobile:loading.updated' : 'mobile:loading.downloaded'), { group: 'nodes' });
		} else if (status.phase === 'failed' && status.canceled) {
			show(t('mobile:loading.canceled'), { status: 'info', group: 'nodes' });
		} else if (status.phase === 'failed') {
			if (status.manual) haptics.error();
			// Said once per streak of failures. A refresh the user asked for and a change of region have their own messages.
			if (hasNodes && !status.switching && !status.manual && !status.repeated) show(t('mobile:loading.usingCache'), { status: 'error', group: 'nodes' });
		}
	}, [status, region, hasNodes, show, update, dismiss, t]);

	return null;
};
