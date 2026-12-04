import { useCallback } from 'react';
import { formatBytes } from '@meshcore-map/core/node-utils';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { API_BASE } from '../config';
import { fetchRegionInfo, hasCachedRegion } from '../data/nodesRepository';
import { useI18n } from '../i18n';
import { useDialog } from '../ui/Dialog';
import { useNodes } from './NodesContext';
import { useSettings } from './SettingsContext';

// Changes the map scope. A region without a saved copy becomes the current one only once its nodes are here, so a canceled or failed download
// leaves the map as it was. confirmed: the user has already agreed to the download.
export const useRegionSwitch = () => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const { sync } = useNodes();
	const { confirm } = useDialog();

	return useCallback(async (region, { confirmed = false } = {}) => {
		// Choosing the current region again gives up on the one being fetched.
		if (region === settings.region) {
			sync.abandonSwitch();
			return;
		}

		if (!hasCachedRegion(region)) {
			const status = sync.getStatus();
			const underway = isSyncing(status) && status.region === region;
			if (region === 'all' && !confirmed && !underway) {
				let size = t('map:unknownSize');
				try {
					const { bytes } = await fetchRegionInfo(API_BASE, region);
					if (bytes) size = t('map:aboutSize', { size: formatBytes(bytes) });
				} catch { /* offline - show the unknown size */ }

				const accepted = await confirm({
					title: t('map:regionWarningTitle'),
					message: t('map:regionWarningText', { size }),
					confirmLabel: t('map:downloadAnyway'),
				});
				if (!accepted) return;
			}

			if (!await sync.sync(region, { switching: true })) return;
		}

		update({ region });
	}, [settings.region, update, sync, confirm, t]);
};
