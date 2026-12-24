import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, createEventTarget } from '../test-utils/browser-modules.js';

const stored = new Map();
Object.defineProperty(globalThis, 'localStorage', {
	configurable: true,
	value: {
		getItem: key => stored.get(key) ?? null,
		setItem: (key, value) => stored.set(key, value),
		removeItem: key => stored.delete(key),
	},
});

const { initMapPerspective } = await import('../public/js/map-perspective.js');
const { MAP_PERSPECTIVE_KEY, MAP_RELIEF_KEY } = await import('../public/js/preferences.js');

const DEM = 'meshcore-terrain';
const SHADING = 'meshcore-shading';
const LOADED = { state: 'loaded' };

const setup = ({ saved, savedRelief, startZoom, startCamera } = {}) => {
	stored.clear();
	if (saved) stored.set(MAP_PERSPECTIVE_KEY, saved);
	if (savedRelief) stored.set(MAP_RELIEF_KEY, savedRelief);

	const buttons = Object.fromEntries(['flat', 'globe', 'terrain'].map(view => {
		const button = createElement();
		button.dataset.view = view;
		return [view, button];
	}));
	const reliefSwitch = createElement();
	const gesture = {
		enable() { this.enabled = true; },
		disable() { this.enabled = false; },
		enableRotation() { this.enable(); },
		disableRotation() { this.disable(); },
	};
	const sources = new Map();
	const layers = [];
	const cameras = [];
	const map = createEventTarget({
		dragRotate: { ...gesture }, touchPitch: { ...gesture }, touchZoomRotate: { ...gesture }, keyboard: { ...gesture },
		zoom: 13,
		stop: () => undefined,
		getZoom() { return this.zoom; },
		getSource: id => sources.get(id),
		addSource: (id, source) => sources.set(id, source),
		removeSource: id => sources.delete(id),
		getLayersOrder: () => layers,
		addLayer: ({ id }, before) => layers.splice(before ? layers.indexOf(before) : layers.length, 0, id),
		removeLayer: id => layers.splice(layers.indexOf(id), 1),
		setSky(sky) { this.sky = sky; },
		getProjection() { return this.projection; },
		setProjection(projection) { this.projection = projection; },
		setMinZoom(value) { this.minZoom = value; },
		setMaxZoom(value) { this.maxZoom = value; },
		setMaxPitch(value) { this.maxPitch = value; },
		setTerrain(value) { this.terrain = value; },
		easeTo(camera) {
			cameras.push(camera);
			Object.assign(this, camera);
		},
		jumpTo(camera) { Object.assign(this, camera); },
	});
	const messages = [];
	const shown = {};
	const view = initMapPerspective({
		map,
		menu: { querySelectorAll: () => Object.values(buttons), querySelector: () => reliefSwitch },
		closeMenu: () => undefined,
		showCredits: (_, text) => { shown.credits = text; },
		notify: message => messages.push(message),
		startZoom,
		startCamera,
	});
	const load = (name, { baseLayers = [], needsShading = false, projection, maxZoom = 19 } = {}) => {
		const base = { style: { layers: baseLayers, projection }, attribution: name, needsShading, maxZoom };
		const { style, maxZoom: shownMaxZoom } = view.prepare(name, base);
		shown.maxZoom = shownMaxZoom;
		assert.ok(buttons.globe.disabled);
		assert.ok(reliefSwitch.disabled);
		sources.clear();
		layers.splice(0, Infinity, ...baseLayers.map(({ id }) => id), 'overlay');
		map.setProjection(style.projection);
		map.fire('style.load');
		view.ready(name, base);
		assert.ok(!buttons.globe.disabled);
		return style;
	};
	const click = name => buttons[name].dispatch('click');
	const setRelief = checked => {
		reliefSwitch.checked = checked;
		reliefSwitch.dispatch('change');
	};
	const pressed = () => Object.keys(buttons).filter(name => buttons[name].attributes['aria-pressed'] === 'true');

	return { map, sources, layers, cameras, messages, shown, reliefSwitch, onView: view.onView, load, click, setRelief, pressed, savedView: () => stored.get(MAP_PERSPECTIVE_KEY) };
};

test('globe and terrain survive a change of the basemap', () => {
	const { map, sources, shown, load, click, pressed } = setup();

	load('Esri');
	click('globe');
	assert.equal(map.projection.type, 'globe');
	assert.equal(map.minZoom, -1);
	assert.ok(map.dragRotate.enabled);
	assert.equal(load('MapTiler').projection.type, 'globe');

	click('terrain');
	assert.equal(map.pitch, 60);
	assert.equal(map.minZoom, 1);
	load('Esri');
	assert.deepEqual(pressed(), ['terrain']);
	assert.equal(sources.get(map.terrain.source).encoding, 'terrarium');
	assert.match(shown.credits, /Mapterhorn/);

	click('flat');
	assert.equal(sources.size, 0);
	assert.equal(map.terrain, null);
	assert.equal(map.pitch, 0);
	assert.equal(map.dragRotate.enabled, false);
	assert.equal(shown.credits, 'Esri');
});

test('the tilt limit of a flat map waits until the map has been laid flat', () => {
	const { map, load, click } = setup();

	load('Esri');
	click('terrain');
	click('flat');
	assert.equal(map.maxPitch, 80);
	map.fire('moveend');
	assert.equal(map.maxPitch, 0);
});

test('going back to 3D before the map is flat keeps it tiltable', () => {
	const { map, load, click } = setup();

	load('Esri');
	click('terrain');
	click('flat');
	map.stop = () => map.fire('moveend');
	click('terrain');
	map.fire('moveend');
	assert.equal(map.maxPitch, 80);
});

test('a style that brings a globe of its own does not bend the other views', () => {
	const { map, load, click } = setup();

	assert.equal(load('VersaTiles', { projection: { type: 'globe' } }).projection.type, 'mercator');
	assert.equal(map.projection.type, 'mercator');
	click('globe');
	assert.equal(map.projection.type, 'globe');
	click('terrain');
	assert.equal(map.projection.type, 'mercator');
});

test('the saved view and every later one are reported', () => {
	const { onView, load, click } = setup({ saved: 'terrain' });
	const views = [];

	onView(view => views.push(view));
	load('Esri');
	click('globe');
	click('flat');
	assert.deepEqual(views, ['terrain', 'globe', 'flat']);
});

test('changing the view keeps the place and the zoom', () => {
	const { cameras, load, click } = setup();

	load('Esri');
	for (const name of ['globe', 'terrain', 'globe', 'flat', 'terrain', 'flat']) click(name);
	assert.equal(cameras.length, 6);
	assert.ok(cameras.every(camera => !('zoom' in camera) && !('center' in camera)));
});

test('3D terrain comes closer than the last tiles of the map', () => {
	const { map, shown, load, click } = setup();

	load('Street');
	assert.equal(shown.maxZoom, 19);
	click('terrain');
	assert.equal(map.maxZoom, 20);
	load('Satellite', { maxZoom: 18 });
	assert.equal(shown.maxZoom, 20);
	click('flat');
	assert.equal(map.maxZoom, 17);
});

test('the relief is on only in 3D terrain, until it is switched, and each view remembers its own', () => {
	const { sources, reliefSwitch, load, click, setRelief } = setup();
	const state = () => [reliefSwitch.checked, [...sources.keys()]];

	load('Street', { needsShading: true });
	assert.deepEqual(state(), [false, []]);
	click('globe');
	assert.deepEqual(state(), [false, []]);
	click('terrain');
	assert.deepEqual(state(), [true, [DEM, SHADING]]);

	setRelief(false);
	assert.deepEqual(state(), [false, []]);
	click('globe');
	setRelief(true);
	assert.deepEqual(state(), [true, [DEM, SHADING]]);
	click('flat');
	assert.deepEqual(state(), [false, []]);
	setRelief(true);
	assert.deepEqual(state(), [true, [SHADING]]);
	click('terrain');
	assert.deepEqual(state(), [false, []]);

	const restored = setup({ saved: 'globe', savedRelief: '{"flat":true,"globe":true,"terrain":false}' });
	restored.load('Street', { needsShading: true });
	assert.equal(restored.reliefSwitch.checked, true);
	assert.deepEqual([...restored.sources.keys()], [DEM, SHADING]);
	const broken = setup({ saved: 'terrain', savedRelief: '{"terrain":"no"}' });
	assert.equal(broken.reliefSwitch.checked, true);
});

test('a flat map with a relief of its own has nothing to switch', () => {
	const { sources, reliefSwitch, load, click } = setup({ savedRelief: '{"flat":true}' });

	load('Satellite');
	assert.equal(reliefSwitch.disabled, true);
	assert.equal(reliefSwitch.checked, false);
	assert.equal(sources.size, 0);
	click('globe');
	assert.equal(reliefSwitch.disabled, false);
	click('flat');
	load('Street', { needsShading: true });
	assert.equal(reliefSwitch.disabled, false);
	assert.equal(reliefSwitch.checked, true);
});

test('the shading lies under the labels of the basemap and our own shapes', () => {
	const { layers, load, click } = setup();

	load('Vector', { baseLayers: [{ id: 'land', type: 'fill' }, { id: 'labels', type: 'symbol' }], needsShading: true });
	click('terrain');
	assert.deepEqual(layers, ['land', SHADING, 'labels', 'overlay']);
	click('flat');
	assert.deepEqual(layers, ['land', 'labels', 'overlay']);

	click('terrain');
	load('Raster', { baseLayers: [{ id: 'base', type: 'raster' }], needsShading: true });
	assert.deepEqual(layers, ['base', SHADING, 'overlay']);
	load('Satellite', { baseLayers: [{ id: 'base', type: 'raster' }] });
	assert.deepEqual(layers, ['base', 'overlay']);
});

test('a relief that fails to load is dropped without leaving the view, one that loaded survives a failing tile', () => {
	const { map, sources, messages, shown, load, click, setRelief, pressed } = setup();

	load('Street', { needsShading: true });
	click('terrain');
	map.fire('error', { sourceId: 'other' });
	assert.equal(sources.size, 2);
	map.fire('error', { sourceId: DEM });
	map.fire('error', { sourceId: SHADING });
	assert.equal(map.terrain, null);
	assert.equal(sources.size, 0);
	assert.equal(shown.credits, 'Street');
	assert.deepEqual(pressed(), ['terrain']);
	assert.deepEqual(messages, ['hint', 'failed']);

	setRelief(true);
	map.fire('sourcedata', { sourceId: DEM, tile: LOADED });
	map.fire('error', { sourceId: DEM });
	assert.equal(sources.size, 2);

	load('Esri');
	map.fire('sourcedata', { sourceId: DEM, tile: { state: 'errored' } });
	map.fire('error', { sourceId: DEM });
	assert.equal(sources.size, 0);
	assert.deepEqual(messages, ['hint', 'failed', 'failed']);
});

test('the chosen view is saved, and the default one leaves nothing behind', () => {
	const { load, click, savedView } = setup();

	load('Esri');
	click('globe');
	assert.equal(savedView(), 'globe');
	click('terrain');
	assert.equal(savedView(), 'terrain');
	click('flat');
	assert.equal(savedView(), undefined);
});

test('a link opens its own view without replacing the saved one', () => {
	const { map, pressed, savedView } = setup({ saved: 'globe', startCamera: { view: 'terrain', tilt: 35, heading: -90 } });

	assert.deepEqual(pressed(), ['terrain']);
	assert.deepEqual([map.pitch, map.bearing], [35, -90]);
	assert.equal(savedView(), 'globe');

	assert.equal(setup({ startCamera: { view: 'terrain', tilt: null, heading: 0 } }).map.pitch, 60);
});

test('a saved globe comes back at the zoom the map was opened with', () => {
	const unlinked = setup({ saved: 'globe' });
	assert.deepEqual(unlinked.pressed(), ['globe']);
	assert.equal(unlinked.load('Esri').projection.type, 'globe');
	assert.equal(unlinked.map.zoom, 13);
	assert.equal(unlinked.map.minZoom, -1);

	const linked = setup({ saved: 'globe', startZoom: 0.5 });
	linked.map.fire('style.load');
	assert.equal(linked.map.zoom, 13);
	linked.load('Esri');
	assert.equal(linked.map.zoom, -0.5);

	const moved = setup({ saved: 'globe', startZoom: 0.5 });
	moved.map.zoom = 18;
	moved.load('Esri');
	assert.equal(moved.map.zoom, 18);
});

test('a saved terrain comes back tilted without the hint, and an unknown view is ignored', () => {
	const terrain = setup({ saved: 'terrain' });
	terrain.load('Esri');
	assert.equal(terrain.map.pitch, 60);
	assert.equal(terrain.map.zoom, 13);
	assert.ok(terrain.map.dragRotate.enabled);
	assert.deepEqual([...terrain.sources.keys()], [DEM]);
	assert.deepEqual(terrain.messages, []);

	assert.deepEqual(setup({ saved: 'other' }).pressed(), ['flat']);
});
