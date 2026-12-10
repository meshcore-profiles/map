import { useEffect, useState } from 'react';
import { readCacheUsage } from '../data/mapOffline';

// What is stored per map, read when the panel showing it opens and whenever the saved areas really change. null until read, and where it cannot be measured.
export const useCacheUsage = areas => {
	const [usage, setUsage] = useState(null);
	// A reload of the areas gives a new list even when nothing differs, which is no reason to measure again.
	const revision = areas.map(area => `${area.id}:${area.bytes}`).join();

	useEffect(() => {
		let canceled = false;
		readCacheUsage()
			.then(result => !canceled && setUsage(result))
			.catch(err => console.warn('Map cache usage unavailable:', err.message));

		return () => {
			canceled = true;
		};
	}, [revision]);

	return usage;
};
