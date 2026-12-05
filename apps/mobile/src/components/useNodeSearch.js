import { useEffect, useState } from 'react';
import { searchNodesAsync } from '@meshcore-map/core/nodes';

const NOTHING = { query: '', results: [] };

// The matches of a query as { query, results }. The search runs in slices (tens of thousands of nodes on the worldwide map), and a newer query drops the
// one still running; until it ends the previous matches stay, which the returned query tells apart.
export const useNodeSearch = (nodes, query) => {
	const [found, setFound] = useState(NOTHING);

	useEffect(() => {
		if (!query) {
			setFound(NOTHING);
			return undefined;
		}

		const controller = new AbortController();
		searchNodesAsync(nodes, query, { signal: controller.signal })
			.then(results => results && setFound({ query, results }))
			.catch(err => console.error('Search failed:', err));

		return () => controller.abort();
	}, [nodes, query]);

	return found;
};
