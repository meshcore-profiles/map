import { File } from 'expo-file-system';
import { unpack } from 'msgpackr';
import { runWithTimeout } from '@meshcore-map/core/abort';
import { prepareNodesAsync } from '@meshcore-map/core/nodes';
import { isSuspiciouslySmall } from '@meshcore-map/core/nodes-refresh';
import { fileOf, readJson, writeJson } from '../storage/files';
import { apiFetch, apiHeaders, withTimeout } from './http';

// A download is given up when nothing arrives for this long.
const STALL_TIMEOUT_MS = 30000;

const nodesUrl = (apiBase, region) => `${apiBase}/api/v2/nodes?region=${region}`;
const dataName = region => `nodes-${region}.bin`;
const metaName = region => `nodes-${region}.json`;

export const fetchRegionInfo = (apiBase, region) => withTimeout(async signal => {
	const res = await apiFetch(nodesUrl(apiBase, region), { method: 'HEAD', signal });
	if (!res.ok) throw new Error(`Nodes API returned ${res.status}`);

	// bytes: what is transferred (compressed); dataBytes: the size of the saved file. Either is 0 when unknown.
	const dataBytes = Number(res.headers.get('X-Data-Length')) || 0;

	return { bytes: Number(res.headers.get('Content-Length')) || dataBytes, dataBytes };
});

export const hasCachedRegion = region => fileOf(dataName(region)).exists;

const decode = async file => prepareNodesAsync(unpack(await file.bytes()));

export const readCachedRegion = async region => {
	const meta = await readJson(metaName(region));
	const file = fileOf(dataName(region));
	if (!meta || !file.exists) return null;

	try {
		return { ...await decode(file), ...meta };
	} catch (err) {
		console.error('Cached nodes are unreadable:', err);
		return null;
	}
};

// Each download gets its own temp file, so a canceled one that is still winding down never touches the file of its successor.
let downloads = 0;

// The native download counts decompressed bytes, but knows no total for a compressed response, so the size is asked for beside it.
const trackProgress = (apiBase, region, onProgress) => {
	let dataBytes = 0;
	fetchRegionInfo(apiBase, region)
		.then(info => { dataBytes = info.dataBytes; })
		.catch(err => console.warn('Size of the node set unknown:', err.message));

	return ({ bytesWritten, totalBytes }) => {
		const total = dataBytes || totalBytes;
		if (total > 0) onProgress(Math.min(1, bytesWritten / total));
	};
};

// The cache is replaced only by a file that downloaded completely and decodes, so neither an interrupted download nor a broken response costs the offline copy.
// savedCount: the node count of the copy a much smaller set must not replace; 0 accepts any.
export const downloadRegion = async (apiBase, region, { onProgress, signal, savedCount = 0 } = {}) => {
	const tmp = fileOf(`${dataName(region)}.${++downloads}.tmp`);
	let moved = false;
	let index;
	const report = onProgress && trackProgress(apiBase, region, onProgress);
	try {
		await runWithTimeout((downloadSignal, keepAlive) => File.downloadFileAsync(nodesUrl(apiBase, region), tmp, {
			idempotent: true,
			headers: apiHeaders(),
			signal: downloadSignal,
			onProgress: progress => {
				keepAlive();
				report?.(progress);
			},
		}), { timeoutMs: STALL_TIMEOUT_MS, signal });
		index = await decode(tmp);
		if (signal?.aborted) throw new Error('Download canceled.');
		if (isSuspiciouslySmall(index.nodes.length, savedCount)) throw new Error(`Only ${index.nodes.length} nodes instead of ${savedCount}, keeping the saved copy.`);

		// move() re-points the File instance at the destination, so the temp file must not be cleaned up after a successful move.
		await tmp.move(fileOf(dataName(region)), { overwrite: true });
		moved = true;
	} finally {
		if (!moved && tmp.exists) tmp.delete();
	}

	const meta = { fetchedAt: Date.now() };
	await writeJson(metaName(region), meta);

	return { ...index, ...meta };
};
