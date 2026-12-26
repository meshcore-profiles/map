const DEFAULT_PAUSE_MS = 60 * 1000;

// value: the Retry-After header, a number of seconds or a date. A browser hides it unless the provider exposes it, hence the default.
export const retryAfterMs = (value, now = Date.now()) => {
	const text = value?.trim();
	if (!text) return DEFAULT_PAUSE_MS;
	if ((/^\d+$/).test(text)) return Number(text) * 1000;

	const date = Date.parse(text);

	return Number.isNaN(date) ? DEFAULT_PAUSE_MS : Math.max(0, date - now);
};

// The query is part of the name, because it carries the API key: the limit of one key says nothing about another.
const limitedPart = url => {
	const [address, query = ''] = url.split('?');

	return `${address.split('/').slice(0, 3).join('/')}?${query}`;
};

// Remembers which providers answered 429 (too many requests) and until when they must not be asked again.
export const createRequestPauses = () => {
	const ends = new Map();

	return {
		isPaused: (url, now = Date.now()) => now < (ends.get(limitedPart(url)) ?? 0),
		pause: (url, retryAfter, now = Date.now()) => {
			ends.set(limitedPart(url), now + retryAfterMs(retryAfter, now));
		},
	};
};
