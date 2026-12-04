import { useCallback, useEffect, useRef, useState } from 'react';

// One cancelable job at a time: a new run, cancel() or closing the tool aborts the previous one, so a late result never lands on the map.
export const useTask = () => {
	const controllerRef = useRef(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);

	useEffect(() => () => controllerRef.current?.abort(), []);

	const cancel = useCallback(() => {
		controllerRef.current?.abort();
		controllerRef.current = null;
		setBusy(false);
		setError(null);
	}, []);

	// job(signal) does the work; failureMessage is shown if it throws.
	const run = useCallback(async (job, failureMessage) => {
		controllerRef.current?.abort();
		const controller = new AbortController();
		controllerRef.current = controller;
		setBusy(true);
		setError(null);

		try {
			await job(controller.signal);
		} catch (err) {
			if (controller.signal.aborted) return;

			console.error(failureMessage, err);
			setError(failureMessage);
		} finally {
			if (controllerRef.current === controller) setBusy(false);
		}
	}, []);

	return { busy, error, setError, run, cancel };
};
