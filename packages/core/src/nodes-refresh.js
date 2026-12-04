// When the app downloads a node set again on its own. The copy saved on the device is what it works from; the data upstream changes all the time,
// so only the age of the copy decides. The worldwide set is large and often fetched over mobile data, so it is renewed the least often.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export const NODES_MAX_AGE_MS = { pl: 6 * HOUR, all: 24 * HOUR };
// After a failed automatic download the saved copy is used for this long before the next try.
export const NODES_RETRY_AFTER_MS = 30 * MINUTE;
// A link to a node missing from the copy is worth a download once the copy is older than the interval the server refreshes its data at.
export const NODES_LINK_MAX_AGE_MS = 10 * MINUTE;

// A set that lost this much of the saved one is more likely a fault upstream than reality. The saved copy is what works without a network, so it is
// replaced by such a set only when the user asks for a refresh.
export const MIN_KEPT_SHARE = 0.5;

export const isSuspiciouslySmall = (count, savedCount) => count < savedCount * MIN_KEPT_SHARE;

// fetchedAt: when the saved copy was downloaded; failedAt: the last failed attempt, null without one.
export const needsNodesRefresh = ({ region, fetchedAt, failedAt = null, now = Date.now() }) => {
	const age = now - fetchedAt;
	// A negative age means the clock of the device was set back, so the age cannot be trusted.
	if (age >= 0 && age < NODES_MAX_AGE_MS[region]) return false;

	return failedAt === null || now < failedAt || now - failedAt >= NODES_RETRY_AFTER_MS;
};
