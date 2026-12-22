import test from 'node:test';
import assert from 'node:assert/strict';
import { boundsOf, buildPathFeatures } from '../src/tools/pathFeatures.js';
import { featureCollectionText, featureText, toFeature } from '../src/data/nodeFeatures.js';

test('bounds cover all points, and a single point gets a box of its own', () => {
	assert.deepEqual(boundsOf([{ lat: 50, lng: 19 }, { lat: 52, lng: 21 }]), [19, 50, 21, 52]);

	const [west, south, east, north] = boundsOf([{ lat: 50, lng: 19 }]);
	assert.ok(west < 19 && east > 19 && south < 50 && north > 50);
});

test('a path is drawn as its points, a line and the segment lengths', () => {
	const points = [{ lat: 50, lng: 19 }, { lat: 51, lng: 19 }];
	const kinds = features => features.map(feature => feature.properties.kind);

	assert.deepEqual(kinds(buildPathFeatures(points, { color: '#000', labelFor: () => 'x' })), ['point', 'point', 'line', 'label']);
	assert.deepEqual(kinds(buildPathFeatures(points, { color: '#000', labelFor: () => 'x', segmentLabels: false })), ['point', 'point', 'line']);
	assert.deepEqual(kinds(buildPathFeatures(points.slice(1), { color: '#000', labelFor: () => 'x' })), ['point']);
});

test('a client marker writes letters as map text and leaves other labels to an image', () => {
	const client = name => toFeature({ type: 1, adv_name: name, public_key: 'aa', lat: 1, lon: 2 }).properties;

	assert.equal(client('Jan Nowak').label, 'JN');
	assert.equal(client('Jan Nowak').color, '');
	assert.equal(client('Base 📡').label, '');
	assert.match(client('Base 📡').icon, /^glyph-/);
});

test('the feature of a node is built once', () => {
	const node = { type: 2, status: 'recent', adv_name: 'R', public_key: 'bb', lat: 1, lon: 2 };

	assert.equal(featureText(node), featureText(node));
	assert.deepEqual(JSON.parse(featureCollectionText([node, node])), { type: 'FeatureCollection', features: [toFeature(node), toFeature(node)] });
	assert.deepEqual(JSON.parse(featureCollectionText([])).features, []);
	assert.equal(toFeature(node).properties.icon, 'repeater-recent');
});
