import MapOffline from '../../modules/map-offline';

// Without the module the native map also requests tiles ahead of the view, which some providers forbid (basemap-config.js).
export const mapPrefetches = !MapOffline?.disablePrefetch;

// Tiles are requested for what is on screen only (Android; the module is not built in elsewhere). It applies to the maps mounted at the time of the call.
export const disableMapPrefetch = () => {
	MapOffline?.disablePrefetch?.().catch(err => console.warn('Cannot turn off tile prefetching:', err.message));
};
