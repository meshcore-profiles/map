// The radio presets the app names node settings by and fills the coverage tool with. The copy saved on the device is used at once, with or without a
// network, and only a usable list ever replaces it. Reading, saving and fetching are passed in.
import { normalizeRadioPresets } from './radio-preset-utils.js';

const MINUTE = 60 * 1000;

// On return to the app a copy older than this is fetched again. The list is small and the server caches it this long.
export const PRESETS_RESUME_MAX_AGE_MS = 5 * MINUTE;
// The age an open app renews its copy at, and how long it then waits after a failed attempt.
export const PRESETS_MAX_AGE_MS = 6 * 60 * MINUTE;
export const PRESETS_RETRY_AFTER_MS = 5 * MINUTE;
export const PRESETS_CHECK_INTERVAL_MS = MINUTE;

const isPresetList = data => Array.isArray(data) && data.length > 0 && data.every(item => typeof item?.title === 'string');

// Earlier versions saved the bare list, without the time of the download.
const readCopy = saved => {
	const data = Array.isArray(saved) ? saved : saved?.data;

	return isPresetList(data) ? { presets: normalizeRadioPresets(data), fetchedAt: saved.fetchedAt ?? null } : null;
};

// readSaved() resolves to what save(copy) was last given, or null. fetchData() resolves to the list of /api/v1/radio-presets.
// state: { presets, fetchedAt, syncing }. presets is null until something is known, and empty when there is no copy and none could be fetched.
export const createRadioPresetsStore = ({ readSaved, save, fetchData, now = Date.now }) => {
	let state = { presets: null, fetchedAt: null, syncing: false };
	let failedAt = null;
	let loading = null;
	let running = null;
	const listeners = new Set();

	const publish = patch => {
		state = { ...state, ...patch };
		listeners.forEach(listener => listener());
	};

	const load = () => loading ??= Promise.resolve()
		.then(readSaved)
		.then(saved => {
			const copy = readCopy(saved);
			if (copy) publish(copy);
		})
		.catch(err => console.warn('Saved radio presets unknown:', err.message));

	const download = async () => {
		await load();
		publish({ syncing: true });
		try {
			const data = await fetchData();
			if (!isPresetList(data)) throw new Error('Unusable list of radio presets.');

			const fetchedAt = now();
			failedAt = null;
			publish({ presets: normalizeRadioPresets(data), fetchedAt });
			await Promise.resolve(save({ fetchedAt, data })).catch(err => console.warn('Radio presets not saved:', err.message));

			return true;
		} catch (err) {
			console.warn('Radio presets not refreshed:', err.message);
			failedAt = now();
			publish({ presets: state.presets ?? [] });

			return false;
		} finally {
			publish({ syncing: false });
		}
	};

	// One download at a time. Resolves to whether it brought a list.
	const refresh = () => running ??= download().finally(() => {
		running = null;
	});

	// retryAfterMs: how long a failed attempt is left alone; 0 tries at once.
	const refreshIfOlder = async (maxAgeMs, { retryAfterMs = 0 } = {}) => {
		await load();
		const time = now();
		// A negative age means the clock of the device was set back, so the age cannot be trusted.
		const age = state.fetchedAt === null ? Infinity : time - state.fetchedAt;
		if (age >= 0 && age < maxAgeMs) return false;
		if (failedAt !== null && time >= failedAt && time - failedAt < retryAfterMs) return false;

		return refresh();
	};

	return {
		refresh,
		refreshIfOlder,
		getState: () => state,
		subscribe: listener => {
			listeners.add(listener);

			return () => listeners.delete(listener);
		},
	};
};
