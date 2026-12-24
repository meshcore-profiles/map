import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_PROVIDERS } from '../src/basemap-config.js';
import { esriSourceCredits, tidyEsriStyle, toUnstoredStyle } from '../src/vector-styles.js';
import darkStyle from '../src/openfreemap-dark.json' with { type: 'json' };
import topoStyle from '../src/opentopomap.json' with { type: 'json' };

const GLYPH_SERVER_FONTS = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic'];

test('our own styles use only the fonts of the OpenFreeMap glyph server', () => {
	for (const { glyphs, layers } of [darkStyle, topoStyle]) {
		assert.match(glyphs, /^https:\/\/tiles\.openfreemap\.org\/fonts\//);
		for (const { id, layout } of layers.filter(layer => layer.layout?.['text-field'])) {
			assert.ok(layout['text-font']?.every(font => GLYPH_SERVER_FONTS.includes(font)), id);
		}
	}
});

test('the dark OpenFreeMap style takes everything from the source the app checks before showing it', () => {
	const { tileJson, tileSource } = MAP_PROVIDERS.openFreeMap;
	assert.deepEqual(darkStyle.sources, { [tileSource]: { type: 'vector', url: tileJson } });
});

const style = {
	version: 8,
	sprite: 'https://provider.test/sprite',
	glyphs: 'https://provider.test/{fontstack}/{range}.pbf',
	sources: {
		imagery: { type: 'raster', tiles: ['https://provider.test/{z}/{y}/{x}'], url: 'https://provider.test/imagery', copyrightText: 'x' },
		labels: { type: 'vector', url: 'https://provider.test/labels/VectorTileServer/' },
	},
	layers: [
		{ id: 'land', type: 'fill', paint: { 'fill-pattern': 'dots', 'fill-opacity': 1 } },
		{ id: 'road', type: 'line', 'source-layer': 'Road', minzoom: 5 },
		{ id: 'shield', type: 'symbol', layout: { 'icon-image': 'shield' } },
		{ id: 'city', type: 'symbol', layout: { 'icon-image': 'dot', 'text-field': '{name}', 'text-font': ['Arial Bold'] } },
	],
};

test('an unstored style leaves the native map nothing but volatile tiles to ask its provider for', async () => {
	const asked = [];
	const result = await toUnstoredStyle(tidyEsriStyle(style), {
		glyphs: 'https://fonts.test/{fontstack}/{range}.pbf',
		loadDocument: async url => {
			asked.push(url);
			return { tiles: ['tile/{z}/{y}/{x}.pbf'], maxzoom: 19 };
		},
	});

	assert.deepEqual(asked, ['https://provider.test/labels/VectorTileServer/']);
	assert.deepEqual(result.sources.imagery, { type: 'raster', tiles: ['https://provider.test/{z}/{y}/{x}'], attribution: 'x', maxzoom: 18, volatile: true });
	assert.deepEqual(result.sources.labels, { type: 'vector', tiles: ['https://provider.test/labels/VectorTileServer/tile/{z}/{y}/{x}.pbf'], maxzoom: 19, volatile: true });
	assert.equal('sprite' in result, false);
	assert.equal(result.glyphs, 'https://fonts.test/{fontstack}/{range}.pbf');
	assert.deepEqual(result.layers.map(layer => layer.id), ['land', 'road', 'city']);
	assert.deepEqual(result.layers[0].paint, { 'fill-opacity': 1 });
	assert.equal(result.layers[1].minzoom, 11);
	assert.deepEqual(result.layers[2].layout, { 'text-field': '{name}', 'text-font': ['Noto Sans Bold'] });
});

test('without replacement fonts an unstored style keeps the look of its provider', async () => {
	const result = await toUnstoredStyle(style, { glyphs: null, loadDocument: async () => ({ tiles: ['https://provider.test/{z}/{x}/{y}.pbf'] }) });

	assert.ok(Object.values(result.sources).every(source => source.volatile && source.tiles.length));
	assert.deepEqual({ ...result, sources: null }, { ...style, sources: null });
});

test('a source without tiles fails instead of being left for the native map to fetch and store', async () => {
	await assert.rejects(toUnstoredStyle(style, { glyphs: '', loadDocument: async () => ({}) }), /lists no tiles/);
});

test('the Esri data credits are those of the style sources, each once', () => {
	const tidied = tidyEsriStyle({ layers: [], sources: { a: { attribution: 'Esri', copyrightText: 'old' }, b: { copyrightText: 'Vantor' }, c: { copyrightText: '' } } });
	assert.deepEqual(esriSourceCredits(tidied), ['Esri', 'Vantor']);
	assert.deepEqual(tidied.sources.c, {});
	assert.deepEqual(esriSourceCredits({ sources: { a: { attribution: 'Esri' }, b: { attribution: 'Esri' }, c: {}, d: { attribution: 'TomTom' } } }), ['Esri', 'TomTom']);
});
