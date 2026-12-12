import Bugsnag from '@bugsnag/expo';

// Only the exception, the app version and the OS/runtime are sent: no sessions, breadcrumbs (console, network URLs), user id or device id.
// The device block is cut down to a whitelist, everything else the notifier collects is dropped.
const DEVICE_FIELDS = ['osName', 'osVersion', 'runtimeVersions', 'manufacturer', 'model'];
const APP_FIELDS = ['version', 'releaseStage', 'type'];

let started = false;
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

const scrub = event => {
	if (!enabled) return false;

	event.device = pick(event.device, DEVICE_FIELDS);
	event.app = pick(event.app, APP_FIELDS);
	event.setUser(undefined, undefined, undefined);
	event.clearMetadata('device');
	event.breadcrumbs = [];
	return true;
};

// Turning it off later keeps the notifier loaded but drops every report until it is turned on again. Only production builds report.
export const syncBugsnag = (apiKey, allowed) => {
	enabled = allowed;
	if (started || !apiKey || !allowed) return;

	started = true;
	Bugsnag.start({
		apiKey,
		autoTrackSessions: false,
		enabledBreadcrumbTypes: [],
		enabledReleaseStages: ['production'],
		onError: scrub,
		logger,
	});
};

export const notifyError = (error, onError) => {
	if (started && enabled) Bugsnag.notify(error, onError);
};

export const isReporting = () => started && enabled;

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
	Bugsnag.notify(error, onError, err => {
		if (id !== reportId) return;

		if (queuedPayloads > queuedBefore) setDelivery('queued');
		else setDelivery(err ? 'failed' : 'sent');
	});
};
