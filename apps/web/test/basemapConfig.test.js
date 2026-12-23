import test from 'node:test';
import assert from 'node:assert/strict';
import { getAppBasemaps, getSiteBasemaps } from '../utils/basemapConfig.js';

const from = country => ({ get: name => name === 'cf-ipcountry' ? country : undefined });

test('a key is withheld where all maps of its provider are forbidden', t => {
	const previous = { ...process.env };
	t.after(() => {
		process.env = previous;
	});
	Object.assign(process.env, {
		ESRI_API_KEY: 'esri', CARTO_API_KEY: 'carto', MAPTILER_API_KEY: 'maptiler',
		ESRI_API_KEY_MOBILE: 'esri-app', CARTO_API_KEY_MOBILE: '', MAPTILER_API_KEY_MOBILE: 'maptiler-app',
	});

	assert.deepEqual(getSiteBasemaps(from('PL')), { esriApiKey: 'esri', cartoApiKey: 'carto', maptilerApiKey: 'maptiler', forbidden: [] });
	assert.deepEqual(getSiteBasemaps(from('RU')), { esriApiKey: null, cartoApiKey: 'carto', maptilerApiKey: 'maptiler', forbidden: ['Esri Hybrid'] });

	const { forbidden, ...keys } = getSiteBasemaps(from('IR'));
	assert.deepEqual(keys, { esriApiKey: null, cartoApiKey: null, maptilerApiKey: 'maptiler' });
	assert.equal(forbidden.length, 4);

	assert.deepEqual(getAppBasemaps(from('PL')), { esriApiKey: 'esri-app', cartoApiKey: null, maptilerApiKey: 'maptiler-app', forbidden: [] });
});
