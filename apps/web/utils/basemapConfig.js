import { allowedApiKeys } from '@meshcore-map/core/basemaps';
import getForbiddenMaps from './forbiddenMaps.js';

const readKeys = suffix => ({
	esriApiKey: process.env[`ESRI_API_KEY${suffix}`] || null,
	cartoApiKey: process.env[`CARTO_API_KEY${suffix}`] || null,
	maptilerApiKey: process.env[`MAPTILER_API_KEY${suffix}`] || null,
});

const getConfig = (req, suffix) => {
	const forbidden = getForbiddenMaps(req);

	return { ...allowedApiKeys(readKeys(suffix), forbidden), forbidden };
};

export const getSiteBasemaps = req => getConfig(req, '');

// The app has keys of its own, created without the website's referrer restriction, and never gets the site's.
export const getAppBasemaps = req => getConfig(req, '_MOBILE');
