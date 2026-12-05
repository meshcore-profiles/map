const PLACEHOLDER = /\{\{(\w+)}}/g;

// The CLDR plural categories of the supported languages, as i18next picks them on the server. Hermes has no Intl.PluralRules, hence by hand.
export const pluralCategory = (language, count) => {
	if (count === 1) return 'one';
	if (language !== 'pl' || !Number.isInteger(count)) return 'other';

	const lastDigit = Math.abs(count) % 10;
	const lastTwoDigits = Math.abs(count) % 100;

	return lastDigit >= 2 && lastDigit <= 4 && !(lastTwoDigits >= 12 && lastTwoDigits <= 14) ? 'few' : 'many';
};

// getBundle returns { namespace: {...} }, getLanguage a language code. Both are called on every lookup, so the language can change at runtime.
export const createI18n = ({ getBundle, getLanguage }) => {
	const resolve = key => {
		const [ns, path] = key.includes(':') ? key.split(':') : ['common', key];
		return path.split('.').reduce((o, k) => o?.[k], getBundle()[ns]);
	};

	// A numeric `count` picks the i18next plural variant of the key (`key_one`, `key_few`...), when there is one.
	const resolveCounted = (key, count) => typeof count === 'number'
		? resolve(`${key}_${pluralCategory(getLanguage(), count)}`) ?? resolve(`${key}_other`) ?? resolve(key)
		: resolve(key);

	const t = (key, vars) => {
		const value = resolveCounted(key, vars?.count);
		if (typeof value !== 'string') return key;

		return vars ? value.replace(PLACEHOLDER, (_, k) => vars[k] ?? '') : value;
	};

	return { t, tRaw: resolve };
};
