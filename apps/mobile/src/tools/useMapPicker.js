import { useEffect, useEffectEvent } from 'react';
import { pointFromCoords, pointFromNode } from '@meshcore-map/core/points';
import { haptics } from '../ui/haptics';

export const useMapPicker = (setPicker, active, onPick) => {
	const pick = useEffectEvent(point => {
		haptics.confirm();
		onPick(point);
	});

	useEffect(() => {
		if (!active) return undefined;

		setPicker({
			onMap: coords => pick(pointFromCoords(coords)),
			onNode: node => pick(pointFromNode(node)),
		});

		return () => setPicker(null);
	}, [active, setPicker]);
};
