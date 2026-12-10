import { unpack } from '../vendor/msgpackr/msgpackr.js';
import { prepareNodesAsync } from '/core/nodes.js';
import { getPresets } from './radio-presets.js';
import { showToast } from './toast.js';
import { t } from './i18n.js';

export const apiUrl = region => `/api/v1/nodes?region=${region}`;

// Downloads the node set of a region with the progress shown on the loading overlay. A region is downloaded once per page load.
export const initNodeDownload = ({ loading }) => {
	const cache = {};
	let currentAbort = null;

	// Resolves to { nodes, byType, radioOptions, dataUpdatedAt }, or null when it failed or was canceled.
	const download = async region => {
		currentAbort?.abort();

		if (cache[region]) return cache[region];

		const abortController = new AbortController();
		currentAbort = abortController;

		try {
			loading.setLoading(true);

			loading.setStatus(t('map:loading.connecting'));
			const nodesReq = await fetch(apiUrl(region), { signal: abortController.signal });

			if (!nodesReq.ok) {
				let message = t('map:loading.serverError', { status: nodesReq.status });
				try {
					const body = await nodesReq.json();
					if (body?.message) message = body.message;
				} catch { /* response body wasn't JSON, keep the generic message */ }

				const apiErr = new Error(message);
				apiErr.isApiError = true;
				throw apiErr;
			}

			const dataUpdatedAt = nodesReq.headers.get('X-Data-Updated');
			// The decoded size: the stream below yields decompressed bytes.
			const totalBytes = Number(nodesReq.headers.get('X-Data-Length')) || 0;
			loading.setProgress('connect');

			loading.setStatus(t('map:loading.downloading'));
			const reader = nodesReq.body.getReader();
			const chunks = [];
			let receivedBytes = 0;
			const startTime = performance.now();

			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;

				chunks.push(value);
				receivedBytes += value.length;
				loading.setProgress('download', totalBytes ? receivedBytes / totalBytes : 0);
				loading.showDownload(receivedBytes, totalBytes, (performance.now() - startTime) / 1000);
			}

			loading.setProgress('download');
			loading.showDownloadDone(receivedBytes, totalBytes, t('map:loading.downloadComplete'));

			const nodesBuffer = new Uint8Array(receivedBytes);
			let writeOffset = 0;
			for (const chunk of chunks) {
				nodesBuffer.set(chunk, writeOffset);
				writeOffset += chunk.length;
			}

			loading.setStatus(t('map:loading.unpacking'));
			const nodes = unpack(nodesBuffer);
			loading.setProgress('unpack');

			const presetsPromise = getPresets(abortController.signal);

			const throwIfCanceled = () => {
				if (abortController.signal.aborted) throw new DOMException('Canceled by user', 'AbortError');
			};
			const showProcessed = (end, total) => {
				throwIfCanceled();
				loading.setStatus(t('map:loading.processingNodes', { end, total }));
				loading.setProgress('process', end / total);
			};

			const index = await prepareNodesAsync(nodes, { onProgress: showProcessed });
			showProcessed(nodes.length, nodes.length);

			loading.setStatus(t('map:loading.fetchingPresets'));
			loading.setProgress('presets', 0);
			try {
				await presetsPromise;
			} catch (err) {
				if (err.name === 'AbortError') throw err;
				console.error('Failed to fetch radio presets:', err);
			}
			loading.setProgress('presets');

			loading.setStatus(t('map:loading.ready'));

			cache[region] = { nodes: index.nodes, byType: index.byType, radioOptions: index.radioOptions, dataUpdatedAt };
			return cache[region];
		} catch (err) {
			if (err.name !== 'AbortError') {
				const message = err.isApiError ? err.message : t('map:loading.unexpectedError');
				showToast(message, { status: 'error' });
				console.error(err);
			}
			return null;
		} finally {
			if (currentAbort === abortController) {
				currentAbort = null;
				loading.setLoading(false);
			}
		}
	};

	loading.onCancel(() => currentAbort?.abort());

	return { download, has: region => Boolean(cache[region]) };
};
