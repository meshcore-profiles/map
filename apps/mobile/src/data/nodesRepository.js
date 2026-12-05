import { File } from 'expo-file-system';
import { unpackMultiple } from 'msgpackr';
import { runWithTimeout } from '@meshcore-map/core/abort';
import { decodeNodesAsync } from '@meshcore-map/core/nodes';
import { createNodesStore } from '@meshcore-map/core/nodes-store';
import { fileOf, readJson, writeJson } from '../storage/files';
import { apiFetch, apiHeaders, withTimeout } from './http';
import { featureText } from './nodeFeatures';

// A download is given up when nothing arrives for this long.
const STALL_TIMEOUT_MS = 30000;

const nodesUrl = (apiBase, region) => `${apiBase}/api/v2/nodes?region=${region}`;

export const fetchRegionInfo = (apiBase, region, { timeoutMs } = {}) => withTimeout(async signal => {
	const res = await apiFetch(nodesUrl(apiBase, region), { method: 'HEAD', signal });
	if (!res.ok) throw new Error(`Nodes API returned ${res.status}`);

	// bytes: what is transferred (compressed); dataBytes: the size of the saved file. Either is 0 when unknown.
	const dataBytes = Number(res.headers.get('X-Data-Length')) || 0;

	return { bytes: Number(res.headers.get('Content-Length')) || dataBytes, dataBytes };
}, timeoutMs);

// The native download counts decompressed bytes, but knows no total for a compressed response, so the server is asked for the size. Until it answers,
// the saved copy is the measure.
const trackProgress = (apiBase, region, savedBytes, onProgress) => {
	let dataBytes = savedBytes;
	fetchRegionInfo(apiBase, region)
		.then(info => { dataBytes = info.dataBytes || dataBytes; })
		.catch(err => console.warn('Size of the node set unknown:', err.message));

	return ({ bytesWritten, totalBytes }) => {
		const total = dataBytes || totalBytes;
		if (total > 0) onProgress(Math.min(1, bytesWritten / total));
	};
};

const fetchFile = (region, file, { apiBase, savedBytes, onProgress, signal }) => {
	const report = onProgress && trackProgress(apiBase, region, savedBytes, onProgress);

	return runWithTimeout((downloadSignal, keepAlive) => File.downloadFileAsync(nodesUrl(apiBase, region), file, {
		idempotent: true,
		headers: apiHeaders(),
		signal: downloadSignal,
		onProgress: progress => {
			keepAlive();
			report?.(progress);
		},
	}), { timeoutMs: STALL_TIMEOUT_MS, signal });
};

const decode = async (file, onProgress) => decodeNodesAsync(await file.bytes(), {
	unpackMultiple,
	onNode: featureText,
	onProgress: onProgress && ((done, total) => onProgress(done / total)),
});

// What is saved, and what may replace it: packages/core/src/nodes-store.js.
const store = createNodesStore({ fileOf, readJson, writeJson, fetchFile, decode });

export const { has: hasCachedRegion, readInfo: readCachedInfo, read: readCachedRegion } = store;

export const downloadRegion = (apiBase, region, options) => store.download(region, { ...options, apiBase });
