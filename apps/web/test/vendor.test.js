import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import web from '../package.json' with { type: 'json' };
import mobile from '../../mobile/package.json' with { type: 'json' };

test('the website and the app use the same versions of their shared libraries', () => {
	for (const name of ['msgpackr', 'uqr']) assert.equal(mobile.dependencies[name].replace(/^[\^~]/, ''), web.devDependencies[name], name);
});

test('the vendor README names the pinned versions', async () => {
	const readme = await readFile(new URL('../public/vendor/README.md', import.meta.url), 'utf8');
	const libraries = {
		'leaflet': 'leaflet',
		'maplibre gl js': 'maplibre-gl',
		'maplibre gl leaflet': '@maplibre/maplibre-gl-leaflet',
		'msgpackr': 'msgpackr',
		'supercluster': 'supercluster',
		'kdbush': 'kdbush',
		'uqr': 'uqr',
	};

	for (const [label, name] of Object.entries(libraries)) {
		const row = readme.split('\n').map(line => line.split('|').map(cell => cell.trim())).find(cells => cells[2]?.toLowerCase() === label);
		assert.equal(row?.[3], web.devDependencies[name], name);
	}
});
