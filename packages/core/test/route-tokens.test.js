import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRouteQuery, parseMapLink, parseRoute } from '../src/links.js';
import { buildMeshCorePath } from '../src/measure.js';
import { tooCloseForSight } from '../src/los.js';
import { suggestionQuery } from '../src/points.js';
import { appendRouteToken, lastRouteNode, lastRouteToken, replaceLastRouteToken, resolveRouteToken, routeTokenForNode } from '../src/route.js';

test('nodes are suggested for names and keys, not for coordinates', () => {
	assert.equal(suggestionQuery(' wałcz '), 'wałcz');
	assert.equal(suggestionQuery('52.2297, 21.0122'), '');
	assert.equal(suggestionQuery('   '), '');
});

test('only the last token of a route is completed', () => {
	assert.equal(lastRouteToken('Alfa > bra'), 'bra');
	assert.equal(lastRouteToken('Alfa > '), '');
	assert.equal(replaceLastRouteToken('bra', 'Bravo'), 'Bravo');
	assert.equal(replaceLastRouteToken('Alfa > bra', 'Bravo'), 'Alfa > Bravo');
	assert.equal(replaceLastRouteToken('Alfa,bra', 'Bravo'), 'Alfa, Bravo');
	assert.equal(replaceLastRouteToken('Alfa\nbra', 'Bravo'), 'Alfa\nBravo');
});

test('a chosen node is written by its name only where the name leads back to it', () => {
	const first = { adv_name: 'Alfa', public_key: 'aaaaaaaaaaaaaaaa' };
	const twin = { adv_name: 'Alfa', public_key: 'bbbbbbbbbbbbbbbb' };
	const split = { adv_name: 'A > B', public_key: 'cccccccccccccccc' };
	const nodes = [first, twin, split];

	assert.equal(routeTokenForNode(first, nodes), 'Alfa');
	assert.equal(routeTokenForNode(twin, nodes), 'bbbbbbbbbbbb');
	assert.equal(routeTokenForNode(split, nodes), 'cccccccccccc');
});

test('two points of a terrain analysis cannot stand on one spot', () => {
	const point = { lat: 53.27, lng: 16.47 };

	assert.equal(tooCloseForSight(point, { ...point }), true);
	assert.equal(tooCloseForSight(point, { lat: 53.28, lng: 16.47 }), false);
	assert.equal(tooCloseForSight(point, null), false);
});

test('a MeshCore path lists the key prefixes of the forwarding nodes only', () => {
	const points = [
		{ key: 'aabbccdd', type: 1 },
		{ key: '11223344', type: 2 },
		{ lat: 1, lng: 2 },
		{ key: '55667788', type: 3 },
		{ key: '99aabbcc', type: 4 },
	];

	assert.deepEqual(buildMeshCorePath(points, 1), { text: '11,55', skipped: 3, maxHops: 63, tooLong: false });
	assert.equal(buildMeshCorePath(points, 3).text, '112233,556677');
	assert.equal(buildMeshCorePath(Array.from({ length: 22 }, () => points[1]), 3).tooLong, true);
});

test('a tapped node is appended to a route after a comma', () => {
	assert.equal(appendRouteToken('', 'Alfa'), 'Alfa');
	assert.equal(appendRouteToken('Alfa', 'Bravo'), 'Alfa, Bravo');
	assert.equal(appendRouteToken('Alfa, ', 'Bravo'), 'Alfa, Bravo');
	assert.equal(appendRouteToken('Alfa >\n', 'Bravo'), 'Alfa, Bravo');
});

test('a route travels in a link and prefers the nodes that forward packets', () => {
	assert.equal(buildRouteQuery('a1b2, Piła Rpt > c3'), 'route=a1b2,Pi%C5%82a%20Rpt,c3');
	assert.deepEqual(parseMapLink(`https://x.test/?${buildRouteQuery('a1b2, Piła Rpt')}`), { route: 'a1b2, Piła Rpt' });
	assert.equal(parseRoute(' , '), null);

	const client = { adv_name: 'Client', public_key: 'a1000000', type: 1 };
	const repeater = { adv_name: 'Repeater', public_key: 'a1ffffff', type: 2 };
	const named = { adv_name: 'a1', public_key: 'bb000000', type: 1 };

	assert.equal(resolveRouteToken('A1', [client, repeater]), repeater);
	assert.equal(resolveRouteToken('a1000000', [client, repeater]), client);
	assert.equal(resolveRouteToken('a1', [client, repeater, named]), named);
});

test('the node a route ends with is found, nothing for an empty or unknown end', () => {
	const nodes = [{ adv_name: 'Alpha', public_key: 'ab'.repeat(32), type: 2, lat: 1, lon: 1 }];

	assert.equal(lastRouteNode('Alpha', nodes), nodes[0]);
	assert.equal(lastRouteNode('Zulu, abab, ', nodes), nodes[0]);
	assert.equal(lastRouteNode('', nodes), null);
	assert.equal(lastRouteNode('Zulu', nodes), null);
});
