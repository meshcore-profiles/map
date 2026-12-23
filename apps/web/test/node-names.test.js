import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, createEventTarget } from '../test-utils/browser-modules.js';

const { createClusterMarker, createNodeMarker } = await import('../public/js/node-markers.js');
const { createMastScale, createNodeMasts, mastFrame } = await import('../public/js/node-masts.js');
const { createNodeNames } = await import('../public/js/node-names.js');

const HEIGHT = 800;
const NAME_WIDTH = 100;

const createNode = (name, x, y, type = 2) => ({ adv_name: name, type, status: 'recent', lon: x, lat: y });

// Positions are pixels of the screen, so the tests place the nodes directly. zoom: the one of links.
const setup = (nodes, { pitch = 60, zoom = 15, clusters = [], onMasts = true } = {}) => {
	const container = Object.assign(createElement(), { clientHeight: HEIGHT });
	const map = createEventTarget({
		getContainer: () => container,
		getPitch: () => pitch,
		getBearing: () => 0,
		getZoom: () => zoom - 1,
		getVerticalFieldOfView: () => 36.87,
		project: ({ lng, lat }) => ({ x: lng, y: lat }),
	});
	const markers = new Map(nodes.map(node => [node, createNodeMarker(node, () => undefined)]));
	for (const marker of markers.values()) marker.getElement().querySelector('.node-name').offsetWidth = NAME_WIDTH;
	clusters.forEach(([x, y], i) => {
		const marker = createClusterMarker({ count: 5, lat: y, lon: x }, '', () => undefined);
		marker.getElement().querySelector = () => null;
		markers.set(i, marker);
	});

	const entries = () => [...markers];
	const masts = createNodeMasts({ map, entries });
	const names = createNodeNames({ map, entries, masts });
	masts.setShown(onMasts);
	names.setEnabled(true);
	const elementOf = node => markers.get(node).getElement();

	return {
		map, container, masts, names, elementOf,
		scaleOf: node => Number(elementOf(node).style['--mast-scale']),
		hasName: node => !elementOf(node).querySelector('.node-name').classes.has('node-name-hidden'),
	};
};

test('masts are 1:1 in the center, bigger in front and smaller towards the horizon', () => {
	const scaleAt = createMastScale({ height: HEIGHT, pitch: 60, fov: 36.87, zoom: 15 });

	assert.equal(scaleAt(HEIGHT / 2), 1);
	assert.ok(scaleAt(500) > 1);
	assert.ok(scaleAt(300) < 1);
	assert.equal(scaleAt(-5000), 0.35);
	assert.equal(scaleAt(5000), 1.4);
});

test('without a tilt every mast has the same size, which depends on the zoom', () => {
	const near = createMastScale({ height: HEIGHT, pitch: 0, fov: 36.87, zoom: 15 });
	const far = createMastScale({ height: HEIGHT, pitch: 0, fov: 36.87, zoom: 4 });

	assert.equal(near(0), near(HEIGHT));
	assert.equal(far(0), 0.55);
});

test('masts rise with the tilt of the map', () => {
	const riseAt = pitch => setup([createNode('a', 100, 400)], { pitch }).container.style['--mast-rise'];

	assert.equal(riseAt(60), '1.000');
	assert.equal(riseAt(0), '0.000');
});

test('masts turn with the map and look the same after a quarter turn', () => {
	assert.deepEqual([0, 7.5, 45, 86, 90, 97.5, 180].map(mastFrame), [0, 1, 6, 11, 0, 1, 0]);
	assert.deepEqual([-1, -7.5, -90, -180].map(mastFrame), [0, 11, 0, 0]);
});

test('the mast in front covers the others and keeps its name', () => {
	const front = createNode('front', 100, 430);
	const behind = createNode('behind', 120, 420);
	const aside = createNode('aside', 400, 420);
	const { elementOf, hasName } = setup([behind, front, aside]);

	assert.ok(elementOf(front).style.zIndex > elementOf(behind).style.zIndex);
	assert.deepEqual([front, behind, aside].map(hasName), [true, false, true]);
});

test('a name that the icon of a mast in front would cover is hidden', () => {
	const front = createNode('front', 100, 440);
	const behind = createNode('behind', 150, 405, 1);
	const { hasName } = setup([front, behind]);
	assert.deepEqual([front, behind].map(hasName), [true, false]);

	const alone = setup([behind]);
	assert.ok(alone.hasName(behind));
});

test('far masts and those behind a hill have no name and take no room', () => {
	const hidden = createNode('hidden', 100, 430);
	const behind = createNode('behind', 120, 420);
	const far = createNode('far', 600, 50);
	const { map, elementOf, hasName } = setup([hidden, behind, far]);
	assert.deepEqual([hidden, behind, far].map(hasName), [true, false, false]);

	elementOf(hidden).classList.add('maplibregl-marker-covered');
	map.fire('idle');
	assert.deepEqual([behind, far].map(hasName), [true, false]);
});

test('a 2D map names the nodes only from close up, repeaters first and never over an icon', () => {
	const repeater = createNode('repeater', 100, 100);
	const companion = createNode('companion', 180, 110, 1);
	const aboveCluster = createNode('above a cluster', 400, 100);
	const nodes = [companion, repeater, aboveCluster];
	const options = { onMasts: false, pitch: 0, clusters: [[400, 130]] };

	const near = setup(nodes, options);
	assert.ok(near.container.classes.has('node-names'));
	assert.ok(!near.container.classes.has('node-masts'));
	assert.deepEqual(nodes.map(near.hasName), [false, true, false]);

	const far = setup(nodes, { ...options, zoom: 11 });
	assert.ok(!far.container.classes.has('node-names'));
});

test('masts stay without the names when these are turned off', () => {
	const { container, names } = setup([createNode('a', 100, 400)]);
	names.setEnabled(false);

	assert.ok(container.classes.has('node-masts'));
	assert.ok(!container.classes.has('node-names'));
});

test('masts follow the map only while they are shown, and leave no trace', () => {
	const node = createNode('a', 100, 52);
	const { map, container, masts, names, elementOf, scaleOf } = setup([node], { onMasts: false });
	const flatOrder = elementOf(node).style.zIndex;

	map.fire('move');
	assert.ok(Number.isNaN(scaleOf(node)));

	masts.setShown(true);
	names.refresh();
	assert.ok(container.classes.has('node-masts'));
	assert.ok(scaleOf(node) > 0);
	assert.equal(elementOf(node).style.zIndex, 52);

	masts.setShown(false);
	assert.ok(!container.classes.has('node-masts'));
	assert.equal(elementOf(node).style.zIndex, flatOrder);
});
