// Runs task(signal, keepAlive) and aborts it after the timeout, or when the caller's signal aborts. Browsers and React Native set no timeout of their
// own, so a stalled connection would otherwise wait forever. keepAlive() restarts the timer, for downloads that report progress.
// (AbortSignal.any and AbortSignal.timeout are missing in React Native.)
export const runWithTimeout = async (task, { timeoutMs, signal } = {}) => {
	const controller = new AbortController();
	const abort = () => controller.abort();
	let timer = setTimeout(abort, timeoutMs);
	const keepAlive = () => {
		clearTimeout(timer);
		timer = setTimeout(abort, timeoutMs);
	};

	if (signal?.aborted) abort();
	signal?.addEventListener('abort', abort);

	try {
		return await task(controller.signal, keepAlive);
	} finally {
		clearTimeout(timer);
		signal?.removeEventListener('abort', abort);
	}
};
