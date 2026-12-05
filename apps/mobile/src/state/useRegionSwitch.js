import { useCallback } from 'react';
import { formatBytes } from '@meshcore-map/core/node-utils';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { API_BASE } from '../config';
import { fetchRegionInfo, hasCachedRegion } from '../data/nodesRepository';
import { useI18n } from '../i18n';
import { useDialog } from '../ui/Dialog';
import { useNodes } from './NodesContext';
import { useSettings } from './SettingsContext';

// How long the question about a large download waits for its size.
const SIZE_TIMEOUT_MS = 3000;

// The answer being waited for, shared by every place that switches the region, so repeated taps ask only once.
let question = null;

// Changes the map scope. A region without a saved copy becomes the current one only once its nodes are here, so a canceled or failed download
// leaves the map as it was. confirmed: the user has already agreed to the download.
export const useRegionSwitch = () => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const { sync } = useNodes();
	const { confirm } = useDialog();

	const askToDownload = useCallback(async region => {
		let size = t('map:size.unknown');
		try {
			const { bytes } = await fetchRegionInfo(API_BASE, region, { timeoutMs: SIZE_TIMEOUT_MS });
			if (bytes) size = t('map:size.about', { size: formatBytes(bytes) });
		} catch { /* offline or too slow - show the unknown size */ }

		return confirm({
			title: t('map:region.warning.title'),
			message: t('map:region.warning.message', { size }),
			confirmLabel: t('map:region.warning.confirm'),
		});
	}, [confirm, t]);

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
				question ??= askToDownload(region).finally(() => {
					question = null;
				});
				if (!await question) return;
			}

			if (!await sync.sync(region, { switching: true })) return;
		}

		update({ region });
	}, [settings.region, update, sync, askToDownload]);
};
