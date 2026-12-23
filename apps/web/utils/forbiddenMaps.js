import { forbiddenBasemaps } from '@meshcore-map/core/basemaps';

const REGION_PATTERN = /^(?:[A-Z]{2}-)?([A-Z0-9]{1,3})$/;

// Cloudflare sends the country by default, the region only with its Managed Transform "Add visitor location headers" turned on.
// Without the headers (local development) nothing is forbidden.
export default req => {
	const country = req.get('cf-ipcountry')?.toUpperCase();
	if (!country) return [];

	const [, region] = REGION_PATTERN.exec(req.get('cf-region-code')?.toUpperCase() ?? '') ?? [];

	return forbiddenBasemaps(region ? [country, `${country}-${region}`] : [country]);
};
