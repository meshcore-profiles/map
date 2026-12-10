import { runWithTimeout } from '@meshcore-map/core/abort';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import { APP_VERSION } from '../config';

const REQUEST_TIMEOUT_MS = 15000;

// Cloudflare in front of the API answers 403 to the default okhttp/CFNetwork user agent, so identify the app explicitly.
const USER_AGENTS = {
	pl: `MeshCoreMapPoland/${APP_VERSION} (+${GITHUB_URL})`,
	all: `MeshCoreMapGlobal/${APP_VERSION} (+${GITHUB_URL})`,
};

let userAgent = USER_AGENTS.all;

export const getUserAgent = () => userAgent;

export const setUserAgentRegion = region => {
	userAgent = USER_AGENTS[region] ?? USER_AGENTS.all;
};

export const apiHeaders = headers => ({ 'User-Agent': userAgent, ...headers });

export const apiFetch = (url, init = {}) => fetch(url, { ...init, headers: apiHeaders(init.headers) });

// Runs task(signal) and aborts it after the timeout. The task reads the response body too, so a download that stalls halfway is covered.
export const withTimeout = (task, timeoutMs = REQUEST_TIMEOUT_MS) => runWithTimeout(task, { timeoutMs });

// The data of an answer of the app's API.
export const getJson = url => withTimeout(async signal => {
	const res = await apiFetch(url, { signal });
	if (!res.ok) throw new Error(`${url} returned ${res.status}`);

	return (await res.json()).data;
});
