import { pack, unpack } from '../vendor/msgpackr/msgpackr.js';
import { t } from './i18n.js';

import * as elevation from '/core/elevation-providers.js';

export { haversineDistance, interpolate, curvatureDrop, destinationPoint, parseLatLng } from '/core/geo.js';

export const ELEVATION_PROVIDER = elevation.createElevationProvider({ getSefinekApi: () => window.MAP_CONFIG.sefinekApi, pack, unpack });

export const fetchElevations = points => elevation.fetchElevations(ELEVATION_PROVIDER, points);

export const fetchElevationsChunked = (points, onProgress) => elevation.fetchElevationsChunked(ELEVATION_PROVIDER, points, onProgress);

export const requireFeature = (name, showToast) => {
	if (window.MAP_CONFIG.features?.[name]) return true;

	showToast(t('common:toolUnavailable'), { status: 'error' });
	return false;
};
