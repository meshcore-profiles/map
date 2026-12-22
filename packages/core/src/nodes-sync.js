// Keeps the node set the app shows up to date: reads the saved copy, decides when to download a newer one and runs one download at a time.
// What is shown (data) and what is being done about it (status) are kept apart, so a refresh runs behind the data on screen.
import { NODES_MAX_AGE_MS, needsNodesRefresh } from './nodes-refresh.js';

const NO_NODES = { region: null, nodes: [], byType: {}, radioOptions: {}, fetchedAt: null };
const IDLE = { phase: 'idle' };

export const isSyncing = status => status.phase === 'reading' || status.phase === 'downloading';

// A download the user canceled ends in the same phase, but it is not an error.
export const hasSyncFailed = status => status.phase === 'failed' && !status.canceled;

// readCached(region) resolves to the saved copy or null. download(region, { signal, onProgress, onProcessing, keptCount }) saves and resolves to a new copy;
// keptCount() is the node count of the copy a much smaller set must not replace (0: any set is accepted). A copy is { nodes, byType, radioOptions, fetchedAt }.
//
// status: { phase: 'idle' | 'reading' | 'downloading' | 'failed', region, progress (0-100), processing, update, manual, switching, canceled, repeated, loaded }.
// processing: the set is downloaded and is being prepared; progress then counts that. update: the download renews a saved copy, as opposed to fetching a region for the first time; it stays on the status such a download ends with.
// manual: the user asked for it. switching: it fetches a region the user wants to change to, while another stays on screen.
// repeated: the download before this failed one failed too. loaded: the node count a download asked for by the user ended with.
export const createNodesSync = ({ readCached, download, now = Date.now }) => {
	let data = NO_NODES;
	let status = IDLE;
	// The running work, null when there is none.
	let job = null;
	const failedAt = {};
	// Until when a region the user canceled is left alone.
	const heldUntil = {};
	const listeners = new Set();

	const emit = () => listeners.forEach(listener => listener());

	const setStatus = next => {
		status = next;
		emit();
	};

	const show = (region, copy) => {
		data = { ...copy, region };
		emit();
	};

	const copyOf = region => data.region === region ? data : null;

	const isDue = (region, copy) => now() >= (heldUntil[region] ?? 0) &&
		needsNodesRefresh({ region, fetchedAt: copy?.fetchedAt ?? -Infinity, failedAt: failedAt[region] ?? null, now: now() });

	const describe = (current, phase, extra) => ({ phase, region: current.region, manual: current.manual, switching: current.switching, ...extra });

	// Resolves to whether the region is on screen when the work ends without a failure.
	const run = async current => {
		const { region, controller: { signal } } = current;
		const finish = next => {
			job = null;
			setStatus(next);
		};

		try {
			if (!copyOf(region)) {
				setStatus(describe(current, 'reading'));
				const cached = await readCached(region);
				if (signal.aborted) return false;
				if (cached) show(region, cached);
			}

			const copy = copyOf(region);
			if (copy && !current.force && !isDue(region, copy)) {
				finish(IDLE);
				return true;
			}

			const update = Boolean(copy);
			let progress = 0;
			let processing = false;
			const downloading = () => setStatus(describe(current, 'downloading', { progress, processing, update }));
			// Whole percents only, so a large set does not update the screen once per chunk.
			const advance = (fraction, prepared) => {
				const next = Math.round(fraction * 100);
				if (signal.aborted || (next === progress && prepared === processing) || (processing && !prepared)) return;

				progress = next;
				processing = prepared;
				downloading();
			};
			downloading();
			const downloaded = await download(region, {
				signal,
				keptCount: () => current.manual ? 0 : copy?.nodes.length ?? 0,
				onProgress: fraction => advance(fraction, false),
				onProcessing: share => advance(share, true),
			});
			if (signal.aborted) return false;

			delete failedAt[region];
			delete heldUntil[region];
			show(region, downloaded);
			finish(current.manual ? { ...IDLE, update, loaded: data.nodes.length } : IDLE);
			return true;
		} catch (error) {
			if (signal.aborted) return false;

			console.warn('Failed to load nodes:', error);
			const repeated = failedAt[region] !== undefined;
			failedAt[region] = now();
			// Nodes of another region must not pass for the current one. While only switching, they are still the current ones.
			if (!current.switching && !copyOf(region)) data = NO_NODES;
			finish(describe(current, 'failed', { repeated, error }));
			return false;
		}
	};

	const abort = () => {
		job?.controller.abort();
		job = null;
	};

	// force: download whatever the age of the copy. manual: asked for by the user. auto: a periodic check, which never interrupts running work.
	// switching: the region is not the current one yet.
	const sync = (region, { force = false, manual = false, auto = false, switching = false } = {}) => {
		if (job) {
			if (auto) return Promise.resolve(false);

			if (job.region === region) {
				job.force ||= force;
				job.switching &&= switching;
				if (manual && !job.manual) {
					job.manual = true;
					setStatus({ ...status, manual: true });
				}

				return job.done;
			}

			abort();
			setStatus(IDLE);
		}

		const copy = copyOf(region);
		if (!force && copy && !isDue(region, copy)) {
			if (!auto && status !== IDLE) setStatus(IDLE);

			return Promise.resolve(true);
		}

		// A periodic check of a region without a copy on screen waits like any other retry, and leaves the message about the failure in place.
		if (auto && !copy && !isDue(region, null)) return Promise.resolve(false);

		if (force) delete heldUntil[region];
		const current = { region, force, manual, switching, controller: new AbortController(), done: null };
		job = current;
		current.done = run(current);

		return current.done;
	};

	// Stops the running work at the user's wish.
	const cancel = () => {
		if (!job) return;

		const canceled = job;
		abort();
		heldUntil[canceled.region] = now() + NODES_MAX_AGE_MS[canceled.region];
		if (canceled.switching || copyOf(canceled.region)) {
			setStatus(IDLE);
			return;
		}

		data = NO_NODES;
		setStatus(describe(canceled, 'failed', { canceled: true }));
	};

	// Gives up on a region the user was changing to, running or failed.
	const abandonSwitch = () => {
		if (!status.switching) return;

		if (job) cancel();
		else setStatus(IDLE);
	};

	return {
		sync,
		cancel,
		abandonSwitch,
		stop: abort,
		getData: () => data,
		getStatus: () => status,
		subscribe: listener => {
			listeners.add(listener);

			return () => listeners.delete(listener);
		},
	};
};
