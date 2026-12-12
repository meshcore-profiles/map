import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';

// Kept until the app is closed, so a sheet comes back the way it was left.
const memory = new Map();

export const useRememberedState = (key, initial) => {
	const [value, setValue] = useState(() => (memory.has(key) ? memory.get(key) : initial));

	const set = useCallback(next => setValue(current => {
		const resolved = typeof next === 'function' ? next(current) : next;
		if (key) memory.set(key, resolved);
		return resolved;
	}), [key]);

	return [value, set];
};

// `contentOffset` is applied by the native view before its first frame, so it only counts at mount: give the element a `key` that changes with `memoryKey`.
export const RememberedScrollView = ({ memoryKey, ...props }) => {
	const scrollKey = memoryKey && `scroll:${memoryKey}`;
	const [contentOffset] = useState(() => ({ x: 0, y: memory.get(scrollKey) ?? 0 }));

	return (
		<ScrollView
			{...props}
			contentOffset={contentOffset}
			scrollEventThrottle={16}
			onScroll={event => scrollKey && memory.set(scrollKey, event.nativeEvent.contentOffset.y)}
		/>
	);
};
