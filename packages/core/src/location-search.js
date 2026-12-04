// Finding where the device is. The first fixes usually come from Wi-Fi and cell towers and are rough; GPS needs longer but is what counts outdoors.
// A fix is { lat, lon, accuracy }: accuracy is the radius in meters, absent when the system does not tell.

// Good enough to stop looking: what GPS gives under an open sky.
export const PRECISE_ACCURACY_M = 30;
// How long a better fix is waited for once there is any. Indoors this ends the search with a rough position.
export const SETTLE_MS = 15_000;
// How long a first fix is waited for: without a network GPS may take this long to start.
export const TIMEOUT_MS = 45_000;

const radiusOf = fix => fix.accuracy ?? Infinity;

export const isPrecise = fix => radiusOf(fix) <= PRECISE_ACCURACY_M;

// Resolves to the most accurate fix: at once when it is precise, else the best one after settleMs, else the first to come before timeoutMs.
// null: none came, or the signal aborted the search. watch(onFix) starts the updates and resolves to { remove() }. onFix reports the best so far.
// coarse: the user allowed only the approximate location, so waiting cannot improve it.
export const searchPosition = ({ watch, onFix, signal, coarse = false, settleMs = SETTLE_MS, timeoutMs = TIMEOUT_MS }) => new Promise((resolve, reject) => {
	let best = null;
	let subscription = null;
	let settled = false;
	let done = false;
	const timers = [];

	const finish = end => {
		if (done) return;

		done = true;
		timers.forEach(clearTimeout);
		signal?.removeEventListener('abort', abandon);
		subscription?.remove();
		end();
	};
	const take = () => finish(() => resolve(best));
	function abandon() {
		finish(() => resolve(null));
	}

	if (signal?.aborted) {
		resolve(null);
		return;
	}

	signal?.addEventListener('abort', abandon);
	timers.push(setTimeout(() => {
		settled = true;
		if (best) take();
	}, settleMs), setTimeout(take, timeoutMs));

	watch(fix => {
		if (done) return;

		if (!best || radiusOf(fix) <= radiusOf(best)) best = fix;
		onFix?.(best);
		if (coarse || settled || isPrecise(best)) take();
	}).then(started => {
		if (done) started.remove();
		else subscription = started;
	}).catch(err => finish(() => reject(err)));
});
