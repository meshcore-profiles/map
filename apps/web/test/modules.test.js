import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import modules, { CORE_DIR, listPreloads } from '../utils/modules.js';

const PUBLIC_DIR = path.join(import.meta.dirname, '../public');

test('the preloads name every module of the page once, down to those imported by vendor files', () => {
	const map = modules.preloads['/js/map.js'];

	for (const url of ['/vendor/maplibre/maplibre-gl.mjs', '/vendor/supercluster/kdbush.mjs', '/js/dropdown.js', '/core/geo.js']) assert.ok(map.includes(url), url);
	for (const [entry, urls] of Object.entries(modules.preloads)) {
		assert.equal(new Set(urls).size, urls.length);
		assert.ok(!urls.includes(entry));
	}
});

test('every line that imports something is understood', () => {
	const files = [
		...fs.globSync('js/**/*.js', { cwd: PUBLIC_DIR }).map(file => [`/${file.replaceAll('\\', '/')}`, path.join(PUBLIC_DIR, file)]),
		...fs.globSync('*.js', { cwd: CORE_DIR }).map(file => [`/core/${file}`, path.join(CORE_DIR, file)]),
	];

	for (const [url, file] of files) {
		const specifiers = [...fs.readFileSync(file, 'utf8').matchAll(/(?:^import |^\} from |^(?:import|export) .* from )['"]([^'"]+)['"]/gm)];
		const preloads = listPreloads(url);
		for (const [, specifier] of specifiers) assert.ok(preloads.some(preload => preload === modules.imports[specifier] || preload.endsWith(specifier.replace(/^(?:\.{1,2}\/)+/, '/'))), `${specifier} of ${url}`);
	}
});
