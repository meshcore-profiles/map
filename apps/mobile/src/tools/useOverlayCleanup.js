import { useEffect } from 'react';

// What a tool draws on the map goes away with the tool.
export const useOverlayCleanup = setOverlay => {
	useEffect(() => () => setOverlay(null), [setOverlay]);
};
