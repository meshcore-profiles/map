import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useToast } from '../ui/Toast';

// Tells once per failed load that the map shows saved data. It stays mounted for the whole screen, unlike the status banner, which comes and goes with the map buttons.
export const OfflineNotice = () => {
	const { t } = useI18n();
	const { nodes } = useNodes();
	const { error } = useNodesStatus();
	const showToast = useToast();
	const reported = useRef(null);
	const hasNodes = nodes.length > 0;

	useEffect(() => {
		if (!error || !hasNodes || reported.current === error) return;

		reported.current = error;
		showToast(t('mobile:offline.usingCache'), { status: 'error', group: 'offline' });
	}, [error, hasNodes, showToast, t]);

	return null;
};
