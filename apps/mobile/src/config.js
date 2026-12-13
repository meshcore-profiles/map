import Constants from 'expo-constants';
import { SITES, toMaplibreView } from '@meshcore-map/core/sites';

const extra = Constants.expoConfig?.extra ?? {};

// A value app.config.js left empty arrives as {} here, not as null.
const text = value => (typeof value === 'string' && value ? value : null);

export const APP_VERSION = Constants.expoConfig?.version ?? '0';
// Where the error reports the user allowed go; a build without it has no reporting and asks about none.
export const BUGSNAG_API_KEY = text(extra.bugsnagApiKey);
// The build number of a released package (release.yml); null in a local build.
export const VERSION_CODE = text(extra.versionCode);
export const APP_LICENSE = extra.appLicense;
export const ICON_LICENSES = extra.iconLicenses;
let apiRegion = 'all';

export const setApiRegion = region => {
	apiRegion = region;
};

// Each region talks to its own site: the API, the Referer of the map requests and the links the app hands out.
export const getApiBase = () => (SITES[apiRegion] ?? SITES.all).origin;
export const getApiHost = () => new URL(getApiBase()).host;
export const SEFINEK_API = extra.sefinekApi ?? null;
// SHA-1 of the release signing certificate (public); CARTO checks it for a key restricted to mobile apps.
export const ANDROID_CERT_SHA1 = extra.androidCertSha1 ?? null;
// When this build was made and from which commit (app.config.js); null in a build made outside a git checkout.
export const SDK_VERSION = Constants.expoConfig?.sdkVersion ?? null;
export const MAPLIBRE_VERSION = extra.mapLibreVersion ?? null;
export const BUILD = { time: extra.buildTime ? new Date(extra.buildTime) : null, commit: text(extra.commit) };
export const DEFAULT_VIEW = Object.fromEntries(Object.entries(SITES).map(([region, site]) => [region, toMaplibreView(site.defaultView)]));
