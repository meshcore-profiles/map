import { Paths } from 'expo-file-system';
import { formatBytes } from '@meshcore-map/core/node-utils';

// The free space of the phone as text, null where the system does not tell.
export const freeSpace = () => {
	const bytes = Paths.availableDiskSpace;

	return Number.isFinite(bytes) && bytes > 0 ? formatBytes(bytes) : null;
};
