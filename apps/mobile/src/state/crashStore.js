import { haptics } from '@mobile/ui/haptics';

const listeners = new Set();
let fatal = null;

const setFatal = error => {
	fatal = error;
	for (const listener of listeners) listener();
};

export const crashStore = {
	subscribe(listener) {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
	getFatal: () => fatal,
	clearFatal: () => setFatal(null),
};

// Fatal errors outside rendering would close the app. BugSnag, started later, chains to this handler; the original one runs only in development, for the red screen.
export const installErrorHandlers = () => {
	const previous = globalThis.ErrorUtils?.getGlobalHandler?.();
	globalThis.ErrorUtils?.setGlobalHandler?.((error, isFatal) => {
		console.error('Uncaught error:', error?.message, error?.stack);
		if (isFatal) {
			haptics.crash();
			setFatal(error instanceof Error ? error : new Error(String(error)));
		}
		if (__DEV__) previous?.(error, isFatal);
	});
};
