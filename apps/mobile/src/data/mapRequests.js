import { TransformRequestManager } from '@maplibre/maplibre-react-native';
import { appIdentityHeaders } from '@meshcore-map/core/app-identity';
import { MAP_PROVIDERS } from '@meshcore-map/core/basemap-config';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { ANDROID_CERT_SHA1, getApiBase } from '../config';
import { getUserAgent } from './http';

const hostPattern = hosts => String.raw`^https://([^/]+\.)?(${hosts.map(host => host.replaceAll('.', String.raw`\.`)).join('|')})/`;

const MAP_HOSTS = hostPattern(Object.values(MAP_PROVIDERS).flatMap(({ hosts }) => hosts));
const CARTO_HOSTS = hostPattern(MAP_PROVIDERS.carto.hosts);
// Only for keys that may be restricted to the site's origin. OpenStreetMap forbids a Referer from native apps and CARTO one that is not real.
const REFERER_HOSTS = hostPattern([...MAP_PROVIDERS.esri.hosts, ...MAP_PROVIDERS.maptiler.hosts]);
const REFERER_PATTERN = new RegExp(REFERER_HOSTS);

const getReferer = () => `${getApiBase()}/`;

export const refererHeaders = url => REFERER_PATTERN.test(url) ? { Referer: getReferer() } : {};

let installed = false;

// Re-adding the same id updates a header in place.
const addUserAgentHeader = () => TransformRequestManager.addHeader({ id: 'map-user-agent', name: 'User-Agent', value: getUserAgent(), match: MAP_HOSTS });

const addRefererHeader = () => TransformRequestManager.addHeader({ id: 'map-referer', name: 'Referer', value: getReferer(), match: REFERER_HOSTS });

// The User-Agent and the Referer follow the region.
export const updateMapHeaders = () => {
	if (!installed) return;

	addUserAgentHeader();
	addRefererHeader();
};

// The map servers answer 403 to MapLibre Native's default requests: an API key can be restricted to the site's origin (the website sends it as the Referer)
// and the community tile servers (OpenStreetMap and others) require a User-Agent that identifies the app.
export const installMapRequestHeaders = () => {
	if (installed) return;

	installed = true;
	addUserAgentHeader();
	addRefererHeader();

	// A CARTO key can be restricted to this app: the tile server then expects the app's identity, which a request from the native map does not carry by itself.
	const identity = appIdentityHeaders({
		platform: Platform.OS,
		androidPackage: Constants.expoConfig?.android?.package,
		androidCertSha1: ANDROID_CERT_SHA1,
		iosBundleId: Constants.expoConfig?.ios?.bundleIdentifier,
	});
	for (const [name, value] of Object.entries(identity)) TransformRequestManager.addHeader({ id: `carto-${name.toLowerCase()}`, name, value, match: CARTO_HOSTS });
};
