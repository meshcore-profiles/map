import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, createEventTarget, shownMarkers as shown } from '../test-utils/browser-modules.js';

const { convexHull, createClusterIndex, spreadOffsets } = await import('../public/js/cluster-index.js');
const { createNodeLayer } = await import('../public/js/node-layer.js');

// The zoom of the tests is the one of links; MapLibre's is one lower.
const createMap = () => {
	let box = { west: -180, south: -85, east: 180, north: 85 };
	let zoom = 3;
	const container = createElement();
	const map = createEventTarget({
		getContainer: () => container,
		getCanvasContainer: () => createElement(),
		getBounds: () => ({ getWest: () => box.west, getSouth: () => box.south, getEast: () => box.east, getNorth: () => box.north }),
		getZoom: () => zoom - 1,
		getPitch: () => 0,
		linkZoom: () => zoom,
		cameraForBounds: () => ({ zoom: 5 }),
		project: ({ lng, lat }) => ({ x: lng * 1000, y: lat * 1000 }),
		unproject: ([x, y]) => ({ lng: x / 1000, lat: y / 1000 }),
		easeTo(camera) {
			zoom = camera.zoom + 1;
			this.fire('moveend');
		},
		move(next, nextZoom = zoom) {
			box = next;
			zoom = nextZoom;
			this.fire('moveend');
		},
		clickBackground() {
			this.fire('click', { originalEvent: { target: { closest: () => null } } });
		},
	});

	return map;
};

const WORLD = { west: -180, south: -85, east: 180, north: 85 };
const AWAY = { west: 100, south: -10, east: 110, north: 0 };
const node = (id, lat, lon) => ({ public_key: id, adv_name: id, type: 2, status: 'recent', lat, lon });
const NODES = [node('a', 52, 21), node('b', 52.001, 21.001), node('c', 52.002, 21.002), node('far', -33, 151)];

const setup = animationsEnabled => {
	shown.clear();
	const map = createMap();
	const overlays = new Map();
	overlays.remove = overlays.delete;
	const layer = createNodeLayer({ map, overlays, clusterLabel: count => `${count} nodes`, animationsEnabled });
	const clicked = [];
	layer.onNodeClick(clickedNode => clicked.push(clickedNode));

	return { map, overlays, layer, clicked };
};

const labelOf = marker => marker.getElement().attributes['aria-label'];
const titles = () => [...shown].map(labelOf).sort();
const markerOf = label => [...shown].find(marker => labelOf(marker) === label);
const click = marker => marker.getElement().dispatch('click');

test('nodes are clustered below the clustering zoom and shown one by one from it on', () => {
	const index = createClusterIndex(NODES, 11);

	const far = index.query(WORLD, 3);
	assert.equal(far.length, 2);
	const { cluster } = far.find(item => item.cluster);
	assert.equal(cluster.count, 3);
	assert.deepEqual(index.nodesOf(cluster.id).map(item => item.public_key).sort(), ['a', 'b', 'c']);
	assert.equal(index.query(WORLD, 11).filter(item => item.node).length, 4);
	assert.deepEqual(index.query(AWAY, 11), []);
});

test('the layer holds markers only for what is in view and keeps those that stay', () => {
	const { map, layer, clicked } = setup();

	layer.setNodes(NODES, 11);
	assert.deepEqual(titles(), ['3 nodes', 'far']);

	const far = markerOf('far');
	map.move(WORLD);
	assert.ok(shown.has(far));
	click(far);
	assert.deepEqual(clicked, [NODES[3]]);

	map.move(AWAY);
	assert.deepEqual(titles(), []);

	map.move(WORLD, 12);
	assert.deepEqual(titles(), ['a', 'b', 'c', 'far']);
	layer.setNodes([], 11);
	assert.deepEqual(titles(), []);
});

test('a tilted map holds markers only around its center, not up to the horizon', () => {
	const { map, layer } = setup();
	Object.assign(map.getContainer(), { clientWidth: 1000, clientHeight: 800 });
	Object.assign(map, { getPitch: () => 60, getCenter: () => ({ lat: 52, lng: 21 }) });

	layer.setNodes([...NODES, node('distant', 54, 21)], 11);
	map.move(WORLD, 12);
	assert.deepEqual(titles(), ['a', 'b', 'c']);
});

test('a marker is a button that answers to the keyboard', () => {
	const { layer, clicked } = setup();
	layer.setNodes(NODES, 11);
	const element = markerOf('far').getElement();
	let prevented = 0;
	const press = key => element.dispatch('keydown', { key, preventDefault: () => { prevented += 1; } });

	assert.equal(element.attributes.role, 'button');
	assert.equal(element.tabIndex, 0);
	assert.equal(element.title, 'far');
	press('Tab');
	assert.equal(clicked.length, 0);
	press('Enter');
	press(' ');
	assert.deepEqual(clicked, [NODES[3], NODES[3]]);
	assert.equal(prevented, 2);
});

test('a revealed node keeps its marker until it is released and while it stands by itself', () => {
	const { map, layer } = setup();
	let hidden = 0;
	const onHidden = () => { hidden += 1; };
	layer.setNodes(NODES, 11);
	map.move(WORLD, 12);

	const marker = layer.reveal(NODES[0], onHidden);
	map.move(AWAY);
	assert.deepEqual([...shown], [marker]);

	layer.release(NODES[0]);
	map.move(AWAY);
	assert.equal(shown.size, 0);
	assert.equal(hidden, 0);

	layer.reveal(NODES[0], onHidden);
	map.move(WORLD, 3);
	assert.deepEqual(titles(), ['3 nodes', 'far']);
	assert.equal(hidden, 1);
});

test('a revealed node is reported hidden when its set is replaced or it joins a cluster', () => {
	const { map, layer } = setup();
	const hidden = [];
	layer.setNodes(NODES, 11);
	map.move(WORLD, 11);

	layer.reveal(NODES[0], () => hidden.push('joined'));
	map.move(WORLD, 10);
	assert.deepEqual(hidden, ['joined']);

	layer.reveal(NODES[3], () => hidden.push('replaced'));
	layer.setNodes(NODES, 11);
	assert.deepEqual(hidden, ['joined', 'replaced']);
});

test('a revealed node that is not in the shown set gets a marker, which goes once it is released', () => {
	const { map, layer } = setup();
	layer.setNodes([], 11);

	const marker = layer.reveal(NODES[0]);
	assert.deepEqual([...shown], [marker]);

	layer.release(NODES[0]);
	map.move(WORLD);
	assert.equal(shown.size, 0);
});

test('a cluster shows its outline on hover and zooms in on a click', () => {
	const { map, overlays, layer } = setup();
	layer.setNodes(NODES, 11);
	const cluster = markerOf('3 nodes');

	cluster.getElement().dispatch('mouseenter');
	assert.deepEqual([...overlays.keys()], ['cluster-outline']);
	cluster.getElement().dispatch('mouseleave');
	assert.equal(overlays.size, 0);

	click(cluster);
	assert.equal(map.linkZoom(), 6);
});

test('markers split out of a cluster when zooming in and join it when zooming out', context => {
	context.mock.timers.enable({ apis: ['setTimeout'] });
	const { map, layer } = setup();
	layer.setNodes(NODES.slice(0, 3), 11);
	map.move(WORLD, 10);
	context.mock.timers.tick(1000);
	const [cluster] = shown;

	map.move(WORLD, 11);
	for (const marker of shown) {
		assert.ok(marker.getElement().classes.has('node-moving'));
		const own = NODES.find(item => item.public_key === labelOf(marker));
		assert.deepEqual([marker.lngLat, marker.opacity], [{ lng: own.lon, lat: own.lat }, '1']);
	}
	assert.ok(!shown.has(cluster));
	context.mock.timers.tick(1000);
	assert.ok([...shown].every(marker => !marker.getElement().classes.size));

	const parts = [...shown];
	map.move(WORLD, 10);
	assert.equal(shown.size, 4);
	assert.ok(parts.every(marker => marker.opacity === '0'));
	context.mock.timers.tick(1000);
	assert.deepEqual(titles(), ['3 nodes']);
});

test('turning off motion skips the cluster transition on the next zoom', () => {
	let enabled = true;
	const { map, layer } = setup(() => enabled);
	layer.setNodes(NODES.slice(0, 3), 11);
	map.move(WORLD, 10);
	enabled = false;
	map.move(WORLD, 11);
	assert.deepEqual(titles(), ['a', 'b', 'c']);
	assert.ok([...shown].every(marker => !marker.getElement().classes.has('node-moving')));
	map.move(WORLD, 10);
	assert.deepEqual(titles(), ['3 nodes']);
});

test('a map set in motion ends the transitions, which would lag behind it', context => {
	context.mock.timers.enable({ apis: ['setTimeout'] });
	const { map, layer } = setup();
	layer.setNodes(NODES.slice(0, 3), 11);
	map.move(WORLD, 11);
	map.move(WORLD, 10);
	assert.equal(shown.size, 4);

	map.fire('movestart');
	assert.deepEqual(titles(), ['3 nodes']);
});

test('nodes at one position are spread around their cluster, since no zoom separates them', () => {
	const { map, overlays, layer, clicked } = setup();
	const twins = [node('x', 52, 21), node('y', 52, 21)];
	layer.setNodes(twins, 11);
	const [cluster] = shown;

	click(cluster);
	assert.equal(map.linkZoom(), 3);
	assert.deepEqual(titles(), ['2 nodes', 'x', 'y']);
	assert.deepEqual([...overlays.keys()], ['spider-legs']);
	assert.equal(cluster.getElement().attributes['aria-expanded'], 'true');
	const parts = [...shown].filter(marker => marker !== cluster);
	assert.notDeepEqual(parts[0].lngLat, parts[1].lngLat);
	assert.equal(layer.reveal(twins[0]), markerOf('x'));
	click(parts[0]);
	assert.equal(clicked.length, 1);

	map.move(WORLD);
	assert.equal(shown.size, 3);
	map.getContainer().dispatch('keydown', { key: 'Escape' });
	assert.deepEqual(titles(), ['2 nodes']);
	assert.equal(overlays.size, 0);
	assert.equal(cluster.opacity, '1');

	cluster.getElement().dispatch('keydown', { key: 'Enter', preventDefault: () => undefined });
	assert.equal(shown.size, 3);
	click(cluster);
	assert.equal(shown.size, 1);
	click(cluster);
	map.fire('zoomstart');
	assert.equal(shown.size, 1);
});

test('nodes sharing a spot stay one cluster at every zoom, and one of them is picked out when revealed', () => {
	const { map, layer } = setup();
	const twins = [node('x', 52, 21), node('y', 52, 21), node('z', 52.001, 21)];
	layer.setNodes(twins, 11);

	map.move(WORLD, 15);
	assert.deepEqual(titles(), ['2 nodes', 'z']);

	const marker = layer.reveal(twins[1]);
	assert.equal(labelOf(marker), 'y');
	assert.deepEqual(titles(), ['2 nodes', 'x', 'y', 'z']);

	map.fire('click', { originalEvent: { target: { closest: () => ({}) } } });
	assert.deepEqual(titles(), ['2 nodes', 'x', 'y', 'z']);
	map.clickBackground();
	assert.deepEqual(titles(), ['2 nodes', 'z']);
});

test('a size change keeps a spread cluster open and moves the same markers apart', () => {
	const { layer } = setup();
	const twins = [node('x', 52, 21), node('y', 52, 21)];
	layer.setNodes(twins, 11);
	const cluster = markerOf('2 nodes');
	const center = cluster.getLngLat();
	click(cluster);
	const marker = layer.reveal(twins[0]);
	const distance = () => Math.hypot(marker.lngLat.lng - center.lng, marker.lngLat.lat - center.lat);
	const before = distance();
	layer.setMarkerLayout({ icon: 1.25, cluster: 1, nameHeight: 20 });
	assert.equal(markerOf('x'), marker);
	assert.ok(Math.abs(distance() / before - 1.25) < 1e-9);
	layer.setMarkerLayout({ icon: 1, cluster: 1.2, nameHeight: 20 });
	assert.equal(distance(), before);
});

test('spread nodes keep apart, however many there are', () => {
	for (const count of [2, 8, 9, 40]) {
		const offsets = spreadOffsets(count);

		assert.equal(offsets.length, count);
		for (const [i, [x, y]] of offsets.entries()) {
			for (const [otherX, otherY] of offsets.slice(i + 1)) assert.ok(Math.hypot(x - otherX, y - otherY) > 20, `${count} nodes`);
		}
	}
});

test('the outline of points leaves out the ones inside', () => {
	const hull = convexHull([[0, 0], [0, 4], [4, 4], [4, 0], [2, 2]]);

	assert.equal(hull.length, 4);
	assert.ok(!hull.some(([lat, lon]) => lat === 2 && lon === 2));
	assert.deepEqual(convexHull([[1, 1]]), [[1, 1]]);
});
