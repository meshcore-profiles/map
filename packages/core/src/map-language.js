// Language of the place names on the vector maps, shared by the website and the app.

// 'local': the names as written where they are. A choice of null follows the site's (app: the region's) language.
export const MAP_LANGUAGES = ['local', 'pl', 'en'];
export const normalizeMapLanguage = value => MAP_LANGUAGES.includes(value) ? value : null;

const NAME_PROPERTY = /^name(?::[\w-]+|_[\w-]+)?$/;
const NAME_TOKEN = /\{name(?::[\w-]+|_[\w-]+)?\}/;

// A copy of the style whose labels prefer the names in the given language and fall back to what the style asked for.
export const localizeMapStyle = (style, language) => {
	if (!Array.isArray(style?.layers)) throw new Error('Invalid map style');
	if (language === 'local') return style;

	const preferred = [['get', `name:${language}`], ['get', `name_${language}`]];
	const translate = expression => {
		if (!Array.isArray(expression) || expression[0] === 'literal') return expression;
		if (expression[0] === 'get' && NAME_PROPERTY.test(expression[1])) return ['coalesce', ...preferred, expression];

		return expression.map(translate);
	};
	const localizeLayer = layer => {
		const field = layer.layout?.['text-field'];
		const isTemplate = typeof field === 'string' && NAME_TOKEN.test(field);
		if (!isTemplate && !Array.isArray(field)) return layer;

		return { ...layer, layout: { ...layer.layout, 'text-field': isTemplate ? ['coalesce', ...preferred, ['get', 'name'], ''] : translate(field) } };
	};

	return { ...style, layers: style.layers.map(localizeLayer) };
};
