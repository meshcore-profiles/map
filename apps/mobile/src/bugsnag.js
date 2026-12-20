import { BUGSNAG_API_KEY, BUILD, getApiBase } from './config';
import { getFallbackI18n } from './i18n';

// Only the exception, the app's version and build, the OS/runtime, the app's language and server, and the time are sent: no sessions, breadcrumbs (console, network URLs), user id or device id.
// The device block is cut down to a whitelist, everything else the notifier collects is dropped.
// runtimeVersions holds the Android API level; versionCode (bundleVersion on iOS) is the build number of the package.
const DEVICE_FIELDS = ['osName', 'osVersion', 'runtimeVersions', 'manufacturer', 'model', 'time'];
const APP_FIELDS = ['version', 'versionCode', 'bundleVersion', 'releaseStage', 'type'];

let BugSnag = null;
let enabled = false;
let queuedPayloads = 0;
let delivery = null;
let reportId = 0;
const listeners = new Set();

const setDelivery = status => {
	delivery = status;
	for (const listener of listeners) listener();
};

// The delivery reports success for a payload it has only queued (offline, or after a failed request), and this log line is its one sign of that.
const logger = {
	debug: (...args) => console.debug('[bugsnag]', ...args),
	info: message => {
		if (message === 'Writing event payload to cache') queuedPayloads += 1;
		console.info('[bugsnag]', message);
	},
	warn: (...args) => console.warn('[bugsnag]', ...args),
	error: (...args) => console.error('[bugsnag]', ...args),
};

const pick = (source, fields) => Object.fromEntries(fields.filter(key => source?.[key] !== undefined).map(key => [key, source[key]]));

const pad = value => String(value).padStart(2, '0');

// The offset of the phone's clock at that moment, e.g. +01:00.
const utcOffset = date => {
	const offset = -date.getTimezoneOffset();
	return `${offset < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
};

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// The time on the phone's clock with its offset, e.g. 2026-12-13T00:41:07.512+01:00.
const localTime = date => `${new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, -1)}${utcOffset(date)}`;

const scrub = event => {
	if (!enabled) return false;

	event.device = pick(event.device, DEVICE_FIELDS);
	event.app = pick(event.app, APP_FIELDS);
	event.setUser(undefined, undefined, undefined);
	event.clearMetadata('device');
	event.breadcrumbs = [];
	event.addMetadata('build', { commit: BUILD.commit, date: BUILD.time?.toISOString() });
	event.addMetadata('time', { local: localTime(new Date()), timeZone: timeZone() });
	event.addMetadata('settings', { language: getFallbackI18n().language, server: getApiBase() });
	return true;
};

// Loaded only once it may report: nothing of it runs without a key and consent. Turning it off later keeps it loaded but drops every report until it is turned on again.
export const syncBugSnag = allowed => {
	enabled = allowed;
	if (BugSnag || !BUGSNAG_API_KEY || !allowed) return;

	BugSnag = require('@bugsnag/expo').default;
	BugSnag.start({
		apiKey: BUGSNAG_API_KEY,
		autoTrackSessions: false,
		enabledBreadcrumbTypes: [],
		enabledReleaseStages: ['production'],
		onError: scrub,
		logger,
	});
};

export const notifyError = (error, onError) => {
	if (BugSnag && enabled) BugSnag.notify(error, onError);
};

export const isReporting = () => BugSnag !== null && enabled;

export const reportDelivery = {
	subscribe(listener) {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
	get: () => delivery,
	// A late answer about an earlier report must not be shown for the next one.
	reset: () => {
		reportId += 1;
		setDelivery(null);
	},
};

export const reportCrash = (error, onError) => {
	if (!isReporting()) return;

	reportDelivery.reset();
	const id = reportId;
	const queuedBefore = queuedPayloads;
	BugSnag.notify(error, onError, err => {
		if (id !== reportId) return;

		if (queuedPayloads > queuedBefore) setDelivery('queued');
		else setDelivery(err ? 'failed' : 'sent');
	});
};
