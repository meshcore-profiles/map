import { useEffect, useState } from 'react';
import { readCacheUsage } from '../data/mapCache';

// What is stored per map, read whenever the panel showing it opens or "revision" changes. null until read, and where it cannot be measured.
export const useCacheUsage = (visible, revision) => {
	const [usage, setUsage] = useState(null);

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
