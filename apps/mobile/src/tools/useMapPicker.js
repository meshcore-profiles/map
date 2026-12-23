import { useEffect, useEffectEvent } from 'react';
import { pointFromCoords, pointFromNode } from '@meshcore-map/core/points';
import { haptics } from '@mobile/ui/haptics';

// Hands the taps of the map to a tool: on nodes (node), elsewhere on the map (map). A kind not asked for behaves as without a tool.
export const useMapPicker = (setPicker, onPick, { map = false, node = false }) => {
	const pick = useEffectEvent(point => {
		haptics.confirm();
		onPick(point);
	});

	useEffect(() => {
		if (!map && !node) return undefined;

		setPicker({
			onMap: map ? coords => pick(pointFromCoords(coords)) : undefined,
			onNode: node ? tapped => pick(pointFromNode(tapped)) : undefined,
		});

		return () => setPicker(null);
	}, [map, node, setPicker]);
};
