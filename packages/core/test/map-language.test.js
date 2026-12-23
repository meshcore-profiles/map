import test from 'node:test';
import assert from 'node:assert/strict';
import { localizeMapStyle } from '../src/map-language.js';
import topoStyle from '../src/opentopomap.json' with { type: 'json' };

test('map labels are localized in a copy of the style', () => {
	const style = { layers: [{ id: 'a', layout: { 'text-field': '{name:latin}' } }, { id: 'b', layout: { 'text-field': ['get', 'name'] } }, { id: 'c' }] };
	const original = structuredClone(style);
	const localized = localizeMapStyle(style, 'pl');

	assert.deepEqual(style, original);
	assert.deepEqual(localized.layers[0].layout['text-field'], ['coalesce', ['get', 'name:pl'], ['get', 'name_pl'], ['get', 'name'], '']);
	assert.deepEqual(localized.layers[1].layout['text-field'], ['coalesce', ['get', 'name:pl'], ['get', 'name_pl'], ['get', 'name']]);
	assert.equal(localized.layers[2], style.layers[2]);
	assert.equal(localizeMapStyle(style, 'local'), style);
});

test('house numbers of OpenTopoMap stay on a localized map', () => {
	const { layers } = localizeMapStyle(topoStyle, 'pl');
	const field = layers.find(layer => layer.id === 'housenumbers').layout['text-field'];

	assert.deepEqual(field, ['concat', ['get', 'housenumber'], '\n', ['coalesce', ['get', 'name:pl'], ['get', 'name_pl'], ['get', 'name']]]);
});
