import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

// The website's modules run here as in the browser: what the import map and the server resolve there is resolved to the same files.
const root = path.join(import.meta.dirname, '../../..');
const fileUrl = file => pathToFileURL(path.join(root, file)).href;
registerHooks({
	resolve(specifier, context, next) {
		if (specifier === 'kdbush') return next(fileUrl('apps/web/public/vendor/supercluster/kdbush.mjs'), context);
		if (specifier.startsWith('/core/')) return next(fileUrl(`packages/core/src/${specifier.slice(6)}`), context);
		return next(specifier, context);
	},
});

// The parts of Leaflet the node layer uses, without a document.
const createLayerObject = extra => {
	const handlers = {};
	return {
		handlers,
		on(types, handler) {
			for (const type of types.split(' ')) (handlers[type] ??= []).push(handler);
			return this;
		},
		fire(type, event) {
			handlers[type]?.forEach(handler => handler(event));
		},
		...extra,
	};
};

const shown = new Set();
const outlines = new Set();
const createBounds = points => ({ points, getCenter: () => points[0] });

globalThis.L = {
	divIcon: options => options,
	point: (x, y) => (y === undefined ? x : { x, y }),
	polyline: () => ({
		addTo() {
			return this;
		},
		remove: () => undefined,
	}),
	latLngBounds: createBounds,
	marker(position, options) {
		const classes = new Set();
		const element = { offsetWidth: 0, setAttribute: () => undefined, classList: { add: name => classes.add(name), remove: name => classes.delete(name) } };

		return createLayerObject({
			position,
			options,
			classes,
			opacity: 1,
			getElement: () => element,
			getLatLng() {
				return this.position;
			},
			setLatLng(next) {
				this.position = next;
			},
			setOpacity(next) {
				this.opacity = next;
			},
			setZIndexOffset: () => undefined,
		});
	},
	polygon: points => {
		const outline = {
			points,
			addTo() {
				outlines.add(outline);
				return outline;
			},
			remove: () => outlines.delete(outline),
		};
		return outline;
	},
	layerGroup: () => ({
		addTo() { return this; },
		addLayer: layer => shown.add(layer),
		removeLayer(layer) {
			shown.delete(layer);
			layer.fire('popupclose');
		},
	}),
};

const createMap = () => {
	let box = { west: -180, south: -85, east: 180, north: 85 };
	let zoom = 3;
	const map = createLayerObject({
		getBounds: () => ({ pad: () => ({ getWest: () => box.west, getSouth: () => box.south, getEast: () => box.east, getNorth: () => box.north }) }),
		getZoom: () => zoom,
		getBoundsZoom: () => 6,
		latLngToLayerPoint: ([lat, lon]) => ({ x: lon * 1000, y: lat * 1000 }),
		layerPointToLatLng: ({ x, y }) => [y / 1000, x / 1000],
		setView(center, next) {
			zoom = next;
			this.fire('moveend');
		},
		move(next, nextZoom = zoom) {
			box = next;
			zoom = nextZoom;
			this.fire('moveend');
		},
	});

	return map;
};

const { convexHull, createClusterIndex, spreadOffsets } = await import('../public/js/cluster-index.js');
const { createNodeLayer } = await import('../public/js/node-layer.js');

const WORLD = { west: -180, south: -85, east: 180, north: 85 };
const AWAY = { west: 100, south: -10, east: 110, north: 0 };
const node = (id, lat, lon) => ({ public_key: id, adv_name: id, type: 2, status: 'recent', lat, lon });
const NODES = [node('a', 52, 21), node('b', 52.001, 21.001), node('c', 52.002, 21.002), node('far', -33, 151)];

const setup = () => {
	shown.clear();
	outlines.clear();
	const map = createMap();
	const layer = createNodeLayer({ map, clusterLabel: count => `${count} nodes` });
	const clicked = [];
	layer.onNodeClick(clickedNode => clicked.push(clickedNode));

	return { map, layer, clicked };
};

const titles = () => [...shown].map(marker => marker.options.title ?? marker.options.alt).sort();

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

	const far = [...shown].find(marker => marker.options.title === 'far');
	map.move(WORLD);
	assert.ok(shown.has(far));
	far.fire('click');
	assert.deepEqual(clicked, [NODES[3]]);

	map.move(AWAY);
	assert.deepEqual(titles(), []);

	map.move(WORLD, 12);
	assert.deepEqual(titles(), ['a', 'b', 'c', 'far']);
	layer.setNodes([], 11);
	assert.deepEqual(titles(), []);
});

test('a revealed node keeps its marker while its popup is open and it stands by itself', () => {
	const { map, layer } = setup();
	layer.setNodes(NODES, 11);
	map.move(WORLD, 12);

	const marker = layer.reveal(NODES[0]);
	map.move(AWAY);
	assert.deepEqual([...shown], [marker]);

	marker.fire('popupclose');
	map.move(AWAY);
	assert.equal(shown.size, 0);

	layer.reveal(NODES[0]);
	map.move(WORLD, 3);
	assert.deepEqual(titles(), ['3 nodes', 'far']);
});

test('a revealed node that is not in the shown set gets a marker, which goes with its popup', () => {
	const { map, layer } = setup();
	layer.setNodes([], 11);

	const marker = layer.reveal(NODES[0]);
	assert.deepEqual([...shown], [marker]);

	marker.fire('popupclose');
	map.move(WORLD);
	assert.equal(shown.size, 0);
});

test('a cluster shows its outline on hover and zooms in on a click', () => {
	const { map, layer } = setup();
	layer.setNodes(NODES, 11);
	const cluster = [...shown].find(marker => marker.options.alt);

	cluster.fire('mouseover');
	assert.equal(outlines.size, 1);
	cluster.fire('mouseout');
	assert.equal(outlines.size, 0);

	cluster.fire('click');
	assert.equal(map.getZoom(), 6);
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
		assert.ok(marker.classes.has('node-moving'));
		const own = NODES.find(item => item.public_key === marker.options.title);
		assert.deepEqual([marker.position, marker.opacity], [[own.lat, own.lon], 1]);
	}
	assert.ok(!shown.has(cluster));
	context.mock.timers.tick(1000);
	assert.ok([...shown].every(marker => !marker.classes.size));

	const parts = [...shown];
	map.move(WORLD, 10);
	assert.equal(shown.size, 4);
	assert.ok(parts.every(marker => marker.opacity === 0));
	context.mock.timers.tick(1000);
	assert.deepEqual(titles(), ['3 nodes']);
});

test('nodes at one position are spread around their cluster, since no zoom separates them', () => {
	const { map, layer, clicked } = setup();
	const twins = [node('x', 52, 21), node('y', 52, 21)];
	layer.setNodes(twins, 11);
	const [cluster] = shown;

	cluster.fire('click');
	assert.equal(map.getZoom(), 3);
	assert.deepEqual(titles(), ['2 nodes', 'x', 'y']);
	const parts = [...shown].filter(marker => marker !== cluster);
	assert.notDeepEqual(parts[0].position, parts[1].position);
	assert.equal(layer.reveal(twins[0]), parts.find(marker => marker.options.title === 'x'));
	parts[0].fire('click');
	assert.equal(clicked.length, 1);

	map.move(WORLD);
	assert.equal(shown.size, 3);
	map.fire('keydown', { originalEvent: { key: 'Escape' } });
	assert.deepEqual(titles(), ['2 nodes']);
	assert.equal(cluster.opacity, 1);

	cluster.fire('keypress', { originalEvent: { key: 'Enter' } });
	assert.equal(shown.size, 3);
	cluster.fire('click');
	assert.equal(shown.size, 1);
	cluster.fire('click');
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
	assert.equal(marker.options.title, 'y');
	assert.deepEqual(titles(), ['2 nodes', 'x', 'y', 'z']);

	map.fire('click');
	assert.deepEqual(titles(), ['2 nodes', 'z']);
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
