import { build, transform } from 'esbuild';
import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const WEB_DIR = path.join(import.meta.dirname, '..');
const VENDOR_DIR = path.join(WEB_DIR, 'public/vendor');

const packageDir = name => {
	const dir = [WEB_DIR, path.join(WEB_DIR, '../..')].map(base => path.join(base, 'node_modules', name)).find(existsSync);
	if (!dir) throw new Error(`Package not installed: ${name}`);
	return dir;
};

const source = (name, file) => path.join(packageDir(name), file);
const target = (dir, file) => path.join(VENDOR_DIR, dir, file);

const copy = (name, dir, files) => Promise.all(Object.entries(files).map(([from, to]) => copyFile(source(name, from), target(dir, to))));

const copyLicense = async (name, dir, fileName = 'LICENSE') => {
	const license = (await readdir(packageDir(name))).find(file => (/^license(\.md|\.txt)?$/i).test(file));
	if (!license) throw new Error(`No license file in ${name}`);
	// Some packages ship CRLF, which git rewrites on Windows only and CI then sees as a change.
	const text = await readFile(source(name, license), 'utf8');
	await writeFile(target(dir, fileName), text.replaceAll('\r\n', '\n'));
};

// Relative to the web directory, so the paths in the source maps are the same on every machine.
const minify = (name, entry, outfile, options) => build({
	absWorkingDir: WEB_DIR,
	entryPoints: [source(name, entry)],
	outfile,
	minify: true,
	sourcemap: true,
	format: 'esm',
	target: 'es2022',
	...options,
});

const buildLeaflet = async () => {
	await copy('leaflet', 'leaflet', { 'dist/leaflet.js': 'leaflet.js', 'dist/leaflet.js.map': 'leaflet.js.map' });

	// The default marker and layer-control images are not shipped.
	const css = (await readFile(source('leaflet', 'dist/leaflet.css'), 'utf8')).replace(/[\w-]+\s*:\s*url\(images\/[^)]*\);?/g, '');
	const { code } = await transform(css, { loader: 'css', minify: true });
	await writeFile(target('leaflet', 'leaflet.css'), code);
	await copyLicense('leaflet', 'leaflet');
};

const buildMaplibre = async () => {
	const files = ['maplibre-gl.mjs', 'maplibre-gl.mjs.map', 'maplibre-gl-worker.mjs', 'maplibre-gl-worker.mjs.map', 'maplibre-gl.css'];
	await copy('maplibre-gl', 'maplibre', Object.fromEntries(files.map(file => [`dist/${file}`, file])));
	await copyLicense('maplibre-gl', 'maplibre');

	await minify('@maplibre/maplibre-gl-leaflet', 'dist/leaflet-maplibre-gl.mjs', target('maplibre', 'leaflet-maplibre-gl.mjs'));
	await copyLicense('@maplibre/maplibre-gl-leaflet', 'maplibre', 'LICENSE.maplibre-gl-leaflet');
};

const buildMsgpackr = async () => {
	await minify('msgpackr', 'index.js', target('msgpackr', 'msgpackr.js'), { bundle: true, platform: 'browser' });
	await copyLicense('msgpackr', 'msgpackr');
};

const buildSupercluster = async () => {
	await copy('supercluster', 'supercluster', { 'index.js': 'supercluster.mjs' });
	await copy('kdbush', 'supercluster', { 'index.js': 'kdbush.mjs' });
	await copyLicense('supercluster', 'supercluster');
	await copyLicense('kdbush', 'supercluster', 'LICENSE.kdbush');
};

const buildUqr = async () => {
	await copy('uqr', 'uqr', { 'dist/index.mjs': 'uqr.mjs' });
	await copyLicense('uqr', 'uqr');
};

await Promise.all([buildLeaflet(), buildMaplibre(), buildMsgpackr(), buildSupercluster(), buildUqr()]);
