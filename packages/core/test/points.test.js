import test from 'node:test';
import assert from 'node:assert/strict';
import { describePoint, indexOfSamePoint, pointFromLink, pointFromNode, pointFromText } from '../src/points.js';

const node = { lat: 52.2, lon: 21, adv_name: 'Alpha', public_key: 'ab'.repeat(32), type: 2, params: { freq: 869.5 } };

test('a linked point keeps its position and takes the data of the node standing there', () => {
	const point = pointFromLink({ lat: 52.20001, lng: 21 }, [node]);

	assert.deepEqual(point, { lat: 52.20001, lng: 21, label: 'Alpha', key: node.public_key, type: 2, radio: node.params });
	assert.deepEqual(pointFromLink({ lat: 10, lng: 10 }, [node]), { lat: 10, lng: 10, label: null });
});

test('typed text is read as a position or as a node', () => {
	assert.deepEqual(pointFromText('50.5, 19.5', [node]), { lat: 50.5, lng: 19.5, label: null });
	assert.equal(pointFromText('alp', [node]).key, node.public_key);
	assert.equal(pointFromText('nothing', [node]), null);
});

test('a point is described by its name, else by its position', () => {
	assert.equal(describePoint({ lat: 1, lng: 2, label: 'Alpha' }), 'Alpha');
	assert.equal(describePoint({ lat: 1, lng: 2, label: null }), '1.00000, 2.00000');
});

test('a point is found again by its node key or by its position', () => {
	const other = { lat: 10, lng: 10, label: null };
	const points = [pointFromNode(node), other];

	assert.equal(indexOfSamePoint(points, pointFromNode({ ...node, lat: 53 })), 0);
	assert.equal(indexOfSamePoint(points, { lat: 10.000001, lng: 10, label: null }), 1);
	assert.equal(indexOfSamePoint(points, { lat: 11, lng: 10, label: null }), -1);
	assert.equal(indexOfSamePoint(points, pointFromNode({ ...node, public_key: 'cd'.repeat(32), lat: 10, lon: 10 })), 1);
});
