import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isViewInRegion, SITES } from '@meshcore-map/core/sites';
import { motionDuration } from '@mobile/ui/motion';
import { DEFAULT_VIEW } from '../config';
import { spacing, TOP_BAR_HEIGHT } from '../theme';
import { DOCKED_MAX_HEIGHT } from '../ui/Sheet';

export const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 };
const FIT_SIDE_PADDING = 40;
const MIN_FIT_HEIGHT = 80;

// The map camera and the moves the screen makes with it. Every returned callback is stable, so the memoised layers do not re-render when the screen does.
export const useMapCamera = ({ mapReady, region, rotateTilt, launchView }) => {
	const insets = useSafeAreaInsets();
	const { height: windowHeight } = useWindowDimensions();
	const cameraRef = useRef(null);

	// Where the map is looking, as last reported by it; until its first report that is the launch view.
	const currentView = useRef(null);
	const trackView = useCallback(event => {
		const { center, zoom } = event.nativeEvent;
		currentView.current = { center, zoom };
	}, []);

	// Narrowing the map to a region moves the camera there only when it looks elsewhere; widening to all nodes keeps the current view.
	// The launch view (the saved one, else the region's default) is the Camera's initialViewState, so the first run only records the region.
	const previousRegion = useRef(null);
	useEffect(() => {
		if (!mapReady) return;

		const previous = previousRegion.current;
		previousRegion.current = region;
		if (!previous || previous === region) return;

		const looking = currentView.current ?? launchView ?? DEFAULT_VIEW[previous];
		if (isViewInRegion(SITES[region], looking)) return;

		const view = DEFAULT_VIEW[region];
		cameraRef.current?.flyTo({ center: view.center, zoom: view.zoom, padding: NO_PADDING, duration: motionDuration(800) });
	}, [mapReady, region, launchView]);

	useEffect(() => {
		if (!rotateTilt) cameraRef.current?.easeTo({ bearing: 0, pitch: 0, duration: motionDuration(300) });
	}, [rotateTilt]);

	// The top bar and the node panel (the bottom half of the screen) cover the map, so the node is centered in the part left between them.
	const nodePadding = useMemo(() => ({ top: insets.top + TOP_BAR_HEIGHT + spacing.sm, left: 0, right: 0, bottom: windowHeight * DOCKED_MAX_HEIGHT }), [insets.top, windowHeight]);
	const flyToNode = useCallback(node => cameraRef.current?.flyTo({ center: [node.lon, node.lat], zoom: 14, padding: nodePadding, duration: motionDuration(800) }), [nodePadding]);
	const easeToNode = useCallback(node => cameraRef.current?.easeTo({ center: [node.lon, node.lat], padding: nodePadding, duration: motionDuration(400) }), [nodePadding]);
	const flyToView = useCallback(({ center, zoom }) => cameraRef.current?.flyTo({ center, zoom, padding: NO_PADDING, duration: motionDuration(800) }), []);
	const fitTo = useCallback(bounds => {
		const top = insets.top + TOP_BAR_HEIGHT + spacing.sm;
		const bottom = Math.max(0, Math.min(windowHeight * DOCKED_MAX_HEIGHT + spacing.md, windowHeight - top - MIN_FIT_HEIGHT));
		cameraRef.current?.fitBounds(bounds, { padding: { top, bottom, left: FIT_SIDE_PADDING, right: FIT_SIDE_PADDING }, duration: motionDuration(600) });
	}, [insets.top, windowHeight]);
	const compassPosition = useMemo(() => ({ top: insets.top + TOP_BAR_HEIGHT + spacing.lg, right: spacing.md }), [insets.top]);

	return { cameraRef, trackView, flyToNode, easeToNode, flyToView, fitTo, compassPosition };
};
