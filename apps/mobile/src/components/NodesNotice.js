import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { haptics } from '../ui/haptics';
import { useToast } from '../ui/Toast';

// Tells how a synchronization of the nodes ended. It stays mounted for the whole screen, unlike the status banner, which comes and goes with the map buttons.
export const NodesNotice = () => {
	const { t } = useI18n();
	const { nodes } = useNodes();
	const status = useNodesStatus();
	const showToast = useToast();
	const reported = useRef(null);
	const hasNodes = nodes.length > 0;

	useEffect(() => {
		if (reported.current === status) return;

		reported.current = status;
		if (status.updated !== undefined) {
			haptics.success();
			showToast(t('mobile:loading.updated', { count: status.updated.toLocaleString() }), { group: 'nodes' });
		} else if (status.phase === 'failed' && !status.canceled) {
			if (status.manual) haptics.error();
			// Said once per streak of failures. A refresh the user asked for and a change of region have their own messages.
			if (hasNodes && !status.switching && !status.manual && !status.repeated) showToast(t('mobile:offline.usingCache'), { status: 'error', group: 'nodes' });
		}
	}, [status, hasNodes, showToast, t]);

	return null;
};
