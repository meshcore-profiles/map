// Something fetched anew each time, with the copy saved last time standing by for a connection that is gone or too slow to wait for.

// The server turned the request down (a revoked key, a removed address), which an old copy must not answer. Timeouts, rate limits, server errors
// and requests without an answer say nothing of the kind.
export const isRefusal = ({ status }) => status >= 400 && status < 500 && status !== 408 && status !== 429;

// load() fetches, and its failure carries the HTTP status where there was one. save(value) keeps what was fetched, however late it arrives.
// readSaved() resolves to { value, current } or null; only a current copy (saved for the very same request) is used without waiting for load() to give up,
// after graceMs. A refusal arriving after that is handed to onLateRefusal(error).
export const loadWithSavedCopy = async ({ load, readSaved, save, graceMs, onLateRefusal }) => {
	const request = load().then(value => {
		save(value);

		return { value };
	}, error => ({ error }));
	const saved = await readSaved();

	let timer;
	const waits = saved?.current ? [request, new Promise(resolve => { timer = setTimeout(resolve, graceMs, null); })] : [request];
	const answer = await Promise.race(waits);
	clearTimeout(timer);

	if (!answer) {
		void request.then(({ error }) => error && isRefusal(error) && onLateRefusal(error));

		return saved.value;
	}

	if (!answer.error) return answer.value;
	if (!saved || isRefusal(answer.error)) throw answer.error;

	return saved.value;
};
