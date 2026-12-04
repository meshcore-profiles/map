import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const sources = new URL('apps/mobile/src/', root);
// Only keys written out in full: the ones built from a template cannot be checked this way.
const KEY = /\bt(?:Raw)?\(\s*'(\w+):([\w.]+)'/g;
const PLURAL = /_(?:zero|one|two|few|many|other)$/;

const keysOf = (value, prefix = '') => Object.entries(value).flatMap(([name, child]) => {
	const key = `${prefix}${name}`;

	return child && typeof child === 'object' ? [key, ...keysOf(child, `${key}.`)] : [key.replace(PLURAL, '')];
});

test('every translation key written in the app exists', () => {
	const used = readdirSync(sources, { recursive: true })
		.filter(file => file.endsWith('.js'))
		.flatMap(file => [...readFileSync(new URL(file.replaceAll('\\', '/'), sources), 'utf8').matchAll(KEY)]);
	const known = new Map();
	const read = namespace => {
		if (!known.has(namespace)) known.set(namespace, new Set(keysOf(JSON.parse(readFileSync(new URL(`locales/en/${namespace}.json`, root), 'utf8')))));

		return known.get(namespace);
	};

	assert.ok(used.length > 0);
	assert.deepEqual(used.filter(([, namespace, key]) => !read(namespace).has(key)).map(([, namespace, key]) => `${namespace}:${key}`), []);
});
