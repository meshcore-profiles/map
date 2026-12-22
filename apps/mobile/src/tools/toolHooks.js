import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { describePoint, pointFromText } from '@meshcore-map/core/points';

// Runs once, when the component appears, with the props and state of that moment.
export const useOnMount = onMount => {
	const run = useEffectEvent(onMount);

	useEffect(() => {
		run();
	}, []);
};

export const useOverlayCleanup = setOverlay => {
	useEffect(() => () => setOverlay(null), [setOverlay]);
};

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

const EMPTY = { point: null, text: '' };

const toState = point => point ? { point, text: describePoint(point) } : EMPTY;

export const usePointInput = (nodes, onChange, initialPoint = null) => {
	const [state, setState] = useState(() => toState(initialPoint));
	const { point, text } = state;

	const assign = next => {
		setState(toState(next));
		onChange?.(next);
	};

	// The text decides. Tapping a button does not blur the field, so whatever uses the point calls this first and gets what the field says now.
	const resolve = () => {
		if (point && text === describePoint(point)) return point;

		const found = pointFromText(text, nodes);
		if (found) {
			assign(found);
		} else if (point) {
			setState({ point: null, text });
			onChange?.(null);
		}

		return found;
	};

	return {
		point,
		text,
		assign,
		resolve,
		setText: next => setState(current => ({ ...current, text: next })),
		clear: () => setState(EMPTY),
	};
};
