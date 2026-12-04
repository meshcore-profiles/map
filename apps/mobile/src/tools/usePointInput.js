import { useState } from 'react';
import { describePoint, pointFromText } from '@meshcore-map/core/points';

const EMPTY = { point: null, text: '' };

const toState = point => point ? { point, text: describePoint(point) } : EMPTY;

// A point of a tool, picked on the map or typed as a node name, key or coordinates. onChange(point) runs whenever the point changes.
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
