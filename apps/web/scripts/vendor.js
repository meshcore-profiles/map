import { build } from 'esbuild';
import path from 'node:path';
import { createVendor } from '../../../global/tools/vendor.js';

const WEB_DIR = path.join(import.meta.dirname, '..');
const { source, target, copy, copyLicense } = createVendor(WEB_DIR);

const buildMaplibre = async () => {
	const files = ['maplibre-gl.mjs', 'maplibre-gl.mjs.map', 'maplibre-gl-worker.mjs', 'maplibre-gl-worker.mjs.map', 'maplibre-gl.css'];
	await copy('maplibre-gl', 'maplibre', Object.fromEntries(files.map(file => [`dist/${file}`, file])));
	await copyLicense('maplibre-gl', 'maplibre');
};

const buildMsgpackr = async () => {
	await build({
		// Relative to the web directory, so the paths in the source map are the same on every machine.
		absWorkingDir: WEB_DIR,
		entryPoints: [source('msgpackr', 'index.js')],
		outfile: target('msgpackr', 'msgpackr.js'),
		bundle: true,
		platform: 'browser',
		minify: true,
		sourcemap: true,
		format: 'esm',
		target: 'es2022',
	});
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

await Promise.all([buildMaplibre(), buildMsgpackr(), buildSupercluster(), buildUqr()]);
