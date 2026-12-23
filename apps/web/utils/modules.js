import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_DIR = path.join(import.meta.dirname, '../public');

export const CORE_DIR = path.join(import.meta.dirname, '../../../packages/core/src');

const IMPORT_MAP = {
	kdbush: '/vendor/supercluster/kdbush.mjs',
	'maplibre-gl': '/vendor/maplibre/maplibre-gl.mjs',
};

const ENTRIES = ['/js/map.js', '/js/embed.js'];

const STATIC_IMPORT = /^(?:import|export)\s+(?:[\w$*{},\s]+?\s+from\s+)?['"]([^'"]+)['"]/gm;

const fileOf = url => (url.startsWith('/core/') ? path.join(CORE_DIR, url.slice('/core/'.length)) : path.join(PUBLIC_DIR, url));

const resolveUrl = (specifier, importer) => {
	if (Object.hasOwn(IMPORT_MAP, specifier)) return IMPORT_MAP[specifier];
	if (!(/^\.{0,2}\//).test(specifier)) throw new Error(`"${specifier}" imported by ${importer} is missing from the import map`);

	return new URL(specifier, `http://localhost${importer}`).pathname;
};

// Everything the entry imports, also indirectly. Without the list a browser finds the modules level by level, a round trip for each.
export const listPreloads = entry => {
	const found = new Set([entry]);

	for (const url of found) {
		for (const [, specifier] of fs.readFileSync(fileOf(url), 'utf8').matchAll(STATIC_IMPORT)) found.add(resolveUrl(specifier, url));
	}

	found.delete(entry);
	return [...found];
};

export default {
	imports: IMPORT_MAP,
	preloads: Object.fromEntries(ENTRIES.map(entry => [entry, listPreloads(entry)])),
};
