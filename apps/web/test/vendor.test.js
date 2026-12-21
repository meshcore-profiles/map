import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readmeVersion } from '../../../global/tools/vendor.js';
import web from '../package.json' with { type: 'json' };
import mobile from '../../mobile/package.json' with { type: 'json' };

test('the website and the app use the same versions of their shared libraries', () => {
	for (const name of ['msgpackr', 'uqr']) assert.equal(mobile.dependencies[name].replace(/^[\^~]/, ''), web.devDependencies[name], name);
});

test('the vendor README names the pinned versions', async () => {
	const readme = await readFile(new URL('../public/vendor/README.md', import.meta.url), 'utf8');
	const libraries = {
		'Leaflet': 'leaflet',
		'MapLibre GL JS': 'maplibre-gl',
		'MapLibre GL Leaflet': '@maplibre/maplibre-gl-leaflet',
		'msgpackr': 'msgpackr',
		'Supercluster': 'supercluster',
		'KDBush': 'kdbush',
		'uqr': 'uqr',
	};

	for (const [label, name] of Object.entries(libraries)) assert.equal(readmeVersion(readme, label), web.devDependencies[name], name);
});
