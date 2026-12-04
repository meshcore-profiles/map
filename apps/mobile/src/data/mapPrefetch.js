import MapOffline from '../../modules/map-offline';

// Tiles are requested for what is on screen only (Android; the module is not built in elsewhere). It applies to the maps mounted at the time of the call.
export const disableMapPrefetch = () => {
	MapOffline?.disablePrefetch?.().catch(err => console.warn('Cannot turn off tile prefetching:', err.message));
};
