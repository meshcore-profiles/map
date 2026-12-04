import { useEffect } from 'react';

export const useOverlayCleanup = setOverlay => {
	useEffect(() => () => setOverlay(null), [setOverlay]);
};
