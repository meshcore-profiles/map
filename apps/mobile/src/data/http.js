import Constants from 'expo-constants';
import { GITHUB_URL } from '@meshcore-map/core/sites';

const REQUEST_TIMEOUT_MS = 15000;

// Cloudflare in front of the API answers 403 to the default okhttp/CFNetwork user agent, so identify the app explicitly.
export const USER_AGENT = `MeshCoreMap/${Constants.expoConfig?.version ?? '0'} (+${GITHUB_URL})`;

export const apiHeaders = headers => ({ 'User-Agent': USER_AGENT, ...headers });

export const apiFetch = (url, init = {}) => fetch(url, { ...init, headers: apiHeaders(init.headers) });

// Runs task(signal) and aborts it after the timeout: React Native sets none, so a stalled connection would otherwise wait forever.
// The task reads the response body too, so a download that stalls halfway is covered.
export const withTimeout = async (task, timeoutMs = REQUEST_TIMEOUT_MS) => {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	try {
		return await task(controller.signal);
	} finally {
		clearTimeout(timer);
	}
};
