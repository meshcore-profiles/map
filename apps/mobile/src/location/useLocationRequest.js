import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '../state/SettingsContext';
import { haptics } from '../ui/haptics';
import { locateDevice } from './device';

// A search for the device location started by the user. What it finds is saved as the place of the user, followed from then on.
// It may take a while, so it can be canceled, and leaving the screen cancels it: a late result never replaces what the user did meanwhile.
export const useLocationRequest = () => {
	const { update } = useSettings();
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState(null);
	// The best position found while the search goes on.
	const [fix, setFix] = useState(null);
	const running = useRef(null);

	useEffect(() => () => running.current?.abort(), []);

	const cancel = useCallback(() => {
		running.current?.abort();
		running.current = null;
		setBusy(false);
		setFix(null);
		setProblem(null);
	}, []);

	// Resolves to { position, approximateOnly }, or null without a position.
	const request = useCallback(async () => {
		cancel();
		const controller = new AbortController();
		running.current = controller;
		setBusy(true);
		const result = await locateDevice({ signal: controller.signal, onFix: setFix });
		if (controller.signal.aborted) return null;

		setBusy(false);
		setFix(null);
		if (result.problem) {
			haptics.error();
			setProblem(result.problem);

			return null;
		}

		haptics.success();
		if (result.approximateOnly) setProblem('approximateOnly');
		update({ location: { ...result.position, source: 'gps' } });

		return result;
	}, [cancel, update]);

	return { busy, problem, fix, request, cancel };
};
