import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { pluralCategory } from '../src/i18n.js';

const root = new URL('../../../', import.meta.url);
const SOURCES = ['apps/web/', 'apps/mobile/src/', 'packages/core/src/'];
const SKIPPED = /(^|\/)(android|node_modules|test|vendor)\//;
const PLURAL = /_(zero|one|two|few|many|other)$/;
// i18next context variants (`meta:description` with the region of the site).
const CONTEXT = /_(all|pl)$/;
// Only keys written out in full: the ones built from a template cannot be checked this way.
// `node` is both a namespace and the prefix of Node.js modules, hence imports are left out.
const KEY = /(?<!from |import\()['"]([a-zA-Z]+):([\w.]+)['"]/g;

const APP_FOLDER = 'mobile/';
const jsonIn = (language, folder) => readdirSync(new URL(`locales/${language}/${folder}`, root)).filter(file => file.endsWith('.json')).map(file => `${folder}${file}`);
const filesOf = language => [...jsonIn(language, ''), ...jsonIn(language, APP_FOLDER)].sort();
const namespaceOf = file => file.slice(file.lastIndexOf('/') + 1, -5);
const read = (language, file) => JSON.parse(readFileSync(new URL(`locales/${language}/${file}`, root), 'utf8'));
const leaves = (value, prefix = '') => Object.entries(value).flatMap(([name, child]) => child && typeof child === 'object' && !Array.isArray(child)
	? leaves(child, `${prefix}${name}.`)
	: [[`${prefix}${name}`, child]]);
const placeholders = value => [...new Set(JSON.stringify(value).match(/\{\{\w+}}/g))].sort();

// A plural key counts once, whatever forms each language needs.
const entriesOf = (language, file) => {
	const entries = new Map();
	for (const [key, value] of leaves(read(language, file))) {
		const base = key.replace(PLURAL, '');
		const entry = entries.get(base) ?? { forms: [], placeholders: new Set() };
		if (base !== key) entry.forms.push(key.match(PLURAL)[1]);
		for (const placeholder of placeholders(value)) entry.placeholders.add(placeholder);
		entries.set(base, entry);
	}

	return entries;
};

const categoriesOf = language => [...new Set([0, 1, 2, 5, 1.5].map(count => pluralCategory(language, count)))].sort();

test('both languages have the same files, keys, placeholders and complete plural forms', () => {
	assert.deepEqual(filesOf('pl'), filesOf('en'));

	for (const file of filesOf('en')) {
		const [en, pl] = ['en', 'pl'].map(language => entriesOf(language, file));
		assert.deepEqual([...pl.keys()].sort(), [...en.keys()].sort(), file);

		for (const [key, entry] of en) {
			const other = pl.get(key);
			assert.deepEqual([...other.placeholders].sort(), [...entry.placeholders].sort(), `${file}: ${key}`);
			assert.equal(other.forms.length > 0, entry.forms.length > 0, `${file}: ${key}`);
			if (!entry.forms.length) continue;
			assert.deepEqual(entry.forms.sort(), categoriesOf('en'), `en/${file}: ${key}`);
			assert.deepEqual(other.forms.sort(), categoriesOf('pl'), `pl/${file}: ${key}`);
		}
	}
});

test('every translation key written in the sources exists', () => {
	const known = new Map(filesOf('en').map(file => {
		const keys = new Set();
		const names = [...entriesOf('en', file).keys()].flatMap(name => [name, name.replace(CONTEXT, '')]);
		for (const name of names) name.split('.').forEach((_, i, parts) => keys.add(parts.slice(0, i + 1).join('.')));

		return [namespaceOf(file), keys];
	}));
	const used = SOURCES.flatMap(folder => readdirSync(new URL(folder, root), { recursive: true })
		.map(file => file.replaceAll('\\', '/'))
		.filter(file => (/\.(js|ejs)$/).test(file) && !SKIPPED.test(file))
		.flatMap(file => [...readFileSync(new URL(`${folder}${file}`, root), 'utf8').matchAll(KEY)].map(([, namespace, key]) => ({ file: `${folder}${file}`, namespace, key }))))
		.filter(({ namespace }) => known.has(namespace));

	assert.ok(used.length > 0);
	assert.deepEqual(used.filter(({ namespace, key }) => !known.get(namespace).has(key)).map(({ file, namespace, key }) => `${file}: ${namespace}:${key}`), []);
});

test('a namespace is one file, and the website does not use the files of the app', () => {
	const files = filesOf('en');
	const namespaces = files.map(namespaceOf);
	assert.equal(new Set(namespaces).size, namespaces.length);

	const appOnly = new Set(files.filter(file => file.startsWith(APP_FOLDER)).map(namespaceOf));
	const web = readdirSync(new URL('apps/web/', root), { recursive: true })
		.map(file => file.replaceAll('\\', '/'))
		.filter(file => (/\.(js|ejs)$/).test(file) && !SKIPPED.test(file))
		.flatMap(file => [...readFileSync(new URL(`apps/web/${file}`, root), 'utf8').matchAll(KEY)].map(([, namespace, key]) => ({ file, namespace, key })));

	assert.deepEqual(web.filter(({ namespace }) => appOnly.has(namespace)).map(({ file, namespace, key }) => `${file}: ${namespace}:${key}`), []);
});
