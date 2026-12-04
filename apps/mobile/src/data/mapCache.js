import { OfflineManager } from '@maplibre/maplibre-react-native';

// The native map keeps the tiles it has shown in an HTTP cache that honors the providers' cache headers, like a browser does, so places already
// seen stay available offline. The app never empties it: only maps whose data may stay on the device are offered (basemap-config.js), and the cache
// drops the least recently used entries only when it is full. The default (50 MB) fills quickly with satellite imagery, hence the much larger limit.
// Areas downloaded for offline use (offlineAreas.js) are stored apart from this cache and do not count against it.
const AMBIENT_CACHE_BYTES = 300 * 1024 * 1024;

export const configureMapCache = () => OfflineManager.setMaximumAmbientCacheSize(AMBIENT_CACHE_BYTES).catch(err => console.warn('Map cache size not set:', err.message));
