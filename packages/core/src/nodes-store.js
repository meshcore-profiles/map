// The node sets saved on the device, one per region: the data as downloaded and a description beside it. This is what the app works from without a
// network, so a copy is only ever replaced by a better one. The file system is passed in.
import { isSuspiciouslySmall } from './nodes-refresh.js';

const dataName = region => `nodes-${region}.bin`;
const metaName = region => `nodes-${region}.json`;

// fileOf(name): { exists, size, move(destination, { overwrite }), delete() }, where move() re-points the instance at the destination.
// readJson(name) resolves to null without a readable file. fetchFile(region, file, options) downloads a set into the file; options.savedBytes is the
// size of the saved data (0 without a copy).
// decode(file, onProgress) resolves to { nodes, byType, radioOptions }; onProgress, if given, takes the done share (0-1) and may throw to stop the work.
export const createNodesStore = ({ fileOf, readJson, writeJson, fetchFile, decode, now = Date.now }) => {
	// Each download gets its own temp file, so a canceled one that is still winding down never touches the file of its successor.
	let downloads = 0;

	// A copy counts only with its description: the first download can be cut off between saving the two.
	const has = region => fileOf(dataName(region)).exists && fileOf(metaName(region)).exists;

	const sizeOf = region => has(region) ? fileOf(dataName(region)).size : 0;

	// About the saved copy of a region without decoding it: { fetchedAt, count }, null without one. count is null for a copy saved without it.
	const readInfo = async region => {
		const meta = has(region) ? await readJson(metaName(region)) : null;

		return meta && { fetchedAt: meta.fetchedAt, count: meta.count ?? null };
	};

	const read = async region => {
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

	// The copy is replaced only by a file that downloaded completely and decodes, so neither an interrupted download nor a broken response costs it.
	// keptCount(): the node count of the copy a much smaller set must not replace, asked once the set is here; 0 accepts any.
	// onProcessing(share): the set is here and is being prepared, which takes a while for a large one. The other options are handed on to fetchFile.
	const download = async (region, { keptCount = () => 0, onProcessing, ...options } = {}) => {
		const tmp = fileOf(`${dataName(region)}.${++downloads}.tmp`);
		let moved = false;
		let index;
		try {
			await fetchFile(region, tmp, { ...options, savedBytes: sizeOf(region) });
			onProcessing?.(0);
			index = await decode(tmp, onProcessing && (share => {
				if (options.signal?.aborted) throw new Error('Download canceled.');
				onProcessing(share);
			}));
			if (options.signal?.aborted) throw new Error('Download canceled.');
			const kept = keptCount();
			if (isSuspiciouslySmall(index.nodes.length, kept)) throw new Error(`Only ${index.nodes.length} nodes instead of ${kept}, keeping the saved copy.`);

			// The temp file must not be cleaned up after a successful move, which re-pointed the instance.
			await tmp.move(fileOf(dataName(region)), { overwrite: true });
			moved = true;
		} finally {
			if (!moved && tmp.exists) tmp.delete();
		}

		const meta = { fetchedAt: now(), count: index.nodes.length };
		await writeJson(metaName(region), meta);

		return { ...index, ...meta };
	};

	return { has, sizeOf, readInfo, read, download };
};
