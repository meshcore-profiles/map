import { useEffect, useEffectEvent } from 'react';

// Runs once, when the component appears, with the props and state of that moment.
export const useOnMount = onMount => {
	const run = useEffectEvent(onMount);

	useEffect(() => {
		run();
	}, []);
};
