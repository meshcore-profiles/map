import { build, transform } from 'esbuild';
import path from 'node:path';
import { createVendor } from '../../../global/tools/vendor.js';

const WEB_DIR = path.join(import.meta.dirname, '..');
const { source, target, copy, copyLicense, buildLeaflet } = createVendor(WEB_DIR);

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

await Promise.all([buildLeaflet(transform), buildMaplibre(), buildMsgpackr(), buildSupercluster(), buildUqr()]);
