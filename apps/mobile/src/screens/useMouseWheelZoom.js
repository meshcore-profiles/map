import { useEffect, useRef } from 'react';
import { PixelRatio, useWindowDimensions } from 'react-native';
import { zoomAtPointer } from '@meshcore-map/core/wheel-zoom';
import { motionDuration } from '@mobile/ui/motion';
import MouseWheel from '../../modules/mouse-wheel';

const EASE_MS = 150;
// While one roll of the wheel is eased, the next notch builds on where the camera is going, not on where it is; a pause drops that target.
const TARGET_GRACE_MS = 100;

export const useMouseWheelZoom = ({ mapRef, cameraRef, enabled, minZoom, maxZoom }) => {
	const { width, height } = useWindowDimensions();
	const size = useRef({ width, height });
	size.current = { width, height };

	useEffect(() => {
		if (!enabled || !MouseWheel) return undefined;

		let target = null;
		let timer = null;
		let queue = Promise.resolve();

		const roll = async ({ x, y, notches }) => {
			const base = target ?? await mapRef.current?.getViewState();
			if (!base || !cameraRef.current) return;

			const density = PixelRatio.get();
			const flat = !base.pitch;
			const pointer = flat ? { x: x / density - size.current.width / 2, y: y / density - size.current.height / 2 } : { x: 0, y: 0 };
			const next = zoomAtPointer(base, notches, pointer, { minZoom, maxZoom });

			target = { ...base, ...next };
			clearTimeout(timer);
			timer = setTimeout(() => { target = null; }, motionDuration(EASE_MS) + TARGET_GRACE_MS);
			cameraRef.current.easeTo({ center: next.center, zoom: next.zoom, duration: motionDuration(EASE_MS) });
		};

		const subscription = MouseWheel.addListener('onWheel', event => {
			queue = queue.then(() => roll(event)).catch(err => console.warn('Wheel zoom failed:', err.message));
		});

		return () => {
			clearTimeout(timer);
			subscription.remove();
		};
	}, [mapRef, cameraRef, enabled, minZoom, maxZoom]);
};
