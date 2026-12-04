// Languages are listed under their own names.
export const LANGUAGE_NAMES = { pl: 'Polski', en: 'English' };

// The automatic option follows the device language.
export const languageOptions = autoLabel => [{ value: 'auto', label: autoLabel }, ...Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }))];
