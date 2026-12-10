import { OfflineManager } from '@maplibre/maplibre-react-native';
import { summarizeCache } from '@meshcore-map/core/map-cache';
import MapOffline from '../../modules/map-offline';

// The native map keeps the tiles it has shown in an HTTP cache that honors the providers' cache headers, like a browser does, so places already
// seen stay available offline. The app never empties it: maps whose data may not stay on the device are kept out of it (basemap-config.js), and the cache
// drops the least recently used entries only when it is full. The default (50 MB) fills quickly with satellite imagery, hence the much larger limit.
// Areas downloaded for offline use (offlineAreas.js) are stored apart from this cache and do not count against it.
export const AMBIENT_CACHE_BYTES = 300 * 1024 * 1024;

export const configureMapCache = () => OfflineManager.setMaximumAmbientCacheSize(AMBIENT_CACHE_BYTES).catch(err => console.warn('Map cache size not set:', err.message));

// What is stored per map (see summarizeCache), null where it cannot be measured (iOS, or a development build made before this was added).
export const readCacheUsage = async () => MapOffline?.cacheUsage ? summarizeCache(await MapOffline.cacheUsage()) : null;

// Without the module the native map also requests tiles ahead of the view, which some providers forbid (basemap-config.js).
export const mapPrefetches = !MapOffline?.disablePrefetch;

// Tiles are requested for what is on screen only (Android; the module is not built in elsewhere). It applies to the maps mounted at the time of the call.
export const disableMapPrefetch = () => {
	MapOffline?.disablePrefetch?.().catch(err => console.warn('Cannot turn off tile prefetching:', err.message));
};
