import { useEffect, useState } from 'react';
import { readCacheUsage } from '../data/mapCache';

// What is stored per map, read whenever the panel showing it opens or the saved areas really change. null until read, and where it cannot be measured.
export const useCacheUsage = (visible, areas) => {
	const [usage, setUsage] = useState(null);
	// A reload of the areas gives a new list even when nothing differs, which is no reason to measure again.
	const revision = areas.map(area => `${area.id}:${area.bytes}`).join();

	useEffect(() => {
		if (!visible) return undefined;

		let canceled = false;
		readCacheUsage()
			.then(result => !canceled && setUsage(result))
			.catch(err => console.warn('Map cache usage unavailable:', err.message));

		return () => {
			canceled = true;
		};
	}, [visible, revision]);

	return usage;
};
