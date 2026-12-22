import { useCallback, useEffect, useState } from 'react';
import { useDebouncedSave } from '../state/useDebouncedSave';
import { loadCamera, saveCamera } from '../storage/camera';

const SAVE_DELAY_MS = 500;

const save = camera => saveCamera(camera).catch(err => console.error('Failed to save the camera:', err));

// The last map position: `savedCamera` is undefined while it loads, null when nothing usable is stored.
export const useSavedCamera = () => {
	const [savedCamera, setSavedCamera] = useState(undefined);
	const scheduleSave = useDebouncedSave(save, SAVE_DELAY_MS);

	useEffect(() => {
		loadCamera().then(setSavedCamera).catch(err => {
			console.warn('Saved camera unknown:', err.message);
			setSavedCamera(null);
		});
	}, []);

	const handleRegionDidChange = useCallback(event => {
		const { center, zoom } = event.nativeEvent;
		scheduleSave({ center, zoom });
	}, [scheduleSave]);

	return { savedCamera, handleRegionDidChange };
};
