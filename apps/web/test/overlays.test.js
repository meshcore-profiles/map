import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventTarget, maplibre } from '../test-utils/browser-modules.js';

const { createOverlays, geojsonSource, lineFeature, OVERLAY_ORDER, polygonFeature } = await import('../public/js/overlays.js');
const { getZoom, moveTo } = await import('../public/js/map-view.js');

const CANVAS = {};

// Refuses what MapLibre refuses: anything between a new style and its style.load, and the same source or layer twice.
const createMap = () => {
	let ready = false;
	let sources = new Set();
	let layers = [];
	const check = () => assert.ok(ready, 'the style is not loaded');

	return createEventTarget({
		layerIds: () => layers.map(layer => layer.id),
		sourceIds: () => [...sources],
		getCanvas: () => CANVAS,
		getSource: id => sources.has(id) || undefined,
		getLayer: id => layers.find(layer => layer.id === id),
		addSource(id) {
			check();
			assert.ok(!sources.has(id), `source ${id} twice`);
			sources.add(id);
		},
		removeSource(id) {
			check();
			assert.ok(!layers.some(layer => layer.source === id), `source ${id} in use`);
			sources.delete(id);
		},
		addLayer(layer, before) {
			check();
			assert.ok(!layers.some(({ id }) => id === layer.id), `layer ${layer.id} twice`);
			const at = before ? layers.findIndex(({ id }) => id === before) : layers.length;
			assert.notEqual(at, -1);
			layers.splice(at, 0, layer);
		},
		removeLayer(id) {
			check();
			layers = layers.filter(layer => layer.id !== id);
		},
		queryRenderedFeatures: (point, options) => options.layers.map(id => ({ properties: { tooltip: `over ${id}` } })),
		startStyle() {
			ready = false;
			this.fire('styledataloading');
		},
		finishStyle({ keep = false } = {}) {
			if (!keep) {
				sources = new Set();
				layers = [{ id: 'base' }];
			}
			ready = true;
			this.fire('style.load');
		},
	});
};

const overlay = (order, extra) => ({ order, source: geojsonSource([]), layers: [{ type: 'fill' }, { type: 'line' }], ...extra });

test('overlays are drawn in their order over the basemap, whenever they were set', () => {
	const map = createMap();
	const overlays = createOverlays(map);

	overlays.set('path', overlay(OVERLAY_ORDER.path));
	assert.deepEqual(map.layerIds(), []);
	map.finishStyle();
	overlays.set('outline', overlay(OVERLAY_ORDER.clusterOutline));
	overlays.set('coverage', overlay(OVERLAY_ORDER.coverage));
	assert.deepEqual(map.layerIds(), ['base', 'outline:0', 'outline:1', 'coverage:0', 'coverage:1', 'path:0', 'path:1']);
});

test('a new basemap gets the overlays again, also those changed while it was loading', () => {
	const map = createMap();
	const overlays = createOverlays(map);
	map.finishStyle();
	overlays.set('a', overlay(1));
	overlays.set('b', overlay(1));

	map.startStyle();
	overlays.remove('a');
	overlays.set('b', overlay(1, { layers: [{ type: 'line' }] }));
	overlays.set('c', overlay(0));
	map.finishStyle();
	assert.deepEqual(map.layerIds(), ['base', 'c:0', 'c:1', 'b:0']);

	map.startStyle();
	map.finishStyle({ keep: true });
	assert.deepEqual(map.layerIds(), ['base', 'c:0', 'c:1', 'b:0']);
	assert.deepEqual(map.sourceIds().sort(), ['b', 'c']);
});

test('replacing or removing an overlay leaves nothing of the old one', () => {
	const map = createMap();
	const overlays = createOverlays(map);
	map.finishStyle();

	overlays.set('a', overlay(1));
	overlays.set('a', overlay(1, { layers: [{ type: 'line' }] }));
	assert.deepEqual(map.layerIds(), ['base', 'a:0']);
	overlays.remove('a');
	overlays.remove('a');
	assert.deepEqual(map.layerIds(), ['base']);
	assert.deepEqual(map.sourceIds(), []);
});

test('the tooltip comes from the shape or the marker under the pointer', () => {
	const map = createMap();
	const overlays = createOverlays(map);
	map.finishStyle();
	overlays.set('silent', overlay(1));
	const hover = target => map.fire('mousemove', { point: {}, lngLat: {}, originalEvent: { target } });

	hover(CANVAS);
	assert.equal(maplibre.Popup.last, undefined);

	overlays.set('talking', overlay(1, { tooltips: true }));
	hover(CANVAS);
	const tooltip = maplibre.Popup.last;
	assert.deepEqual([tooltip.open, tooltip.text], [true, 'over talking:0']);

	hover({ closest: () => ({ dataset: { tooltip: 'a point' } }) });
	assert.deepEqual([tooltip.open, tooltip.text], [true, 'a point']);
	hover({ closest: () => null });
	assert.equal(tooltip.open, false);
});

test('shapes are written as GeoJSON, with the ring of a polygon closed', () => {
	const points = [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }, { lat: 5, lng: 6 }];

	assert.deepEqual(lineFeature(points).geometry, { type: 'LineString', coordinates: [[2, 1], [4, 3], [6, 5]] });
	assert.deepEqual(polygonFeature(points, { kind: 'x' }), { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[2, 1], [4, 3], [6, 5], [2, 1]]] }, properties: { kind: 'x' } });
});

test('zoom levels of links are one above those of MapLibre', () => {
	let camera = null;
	const map = { getZoom: () => 9.9999999, jumpTo(next) { camera = next; } };

	assert.equal(getZoom(map), 11);
	moveTo(map, { lat: 52, lng: 21, zoom: 19 }, { animate: false });
	assert.deepEqual(camera, { center: [21, 52], zoom: 18 });
});
