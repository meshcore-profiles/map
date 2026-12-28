import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../test-utils/browser-modules.js';

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });

const { cameraMotion } = await import('../public/js/motion.js');
const { fitPoints, moveTo } = await import('../public/js/map-view.js');

const prefer = (choice, systemReduces) => {
	const { dataset } = globalThis.document.documentElement;
	if (choice) dataset.motion = choice;
	else delete dataset.motion;
	globalThis.matchMedia = () => ({ matches: systemReduces });
};

test('the choice in the settings decides about camera moves, and without one the system does', () => {
	for (const [choice, systemReduces, animate] of [
		['', false, true],
		['', true, false],
		['on', true, true],
		['off', false, false],
	]) {
		prefer(choice, systemReduces);
		assert.deepEqual(cameraMotion(), { animate, essential: true }, `${choice || 'system'}, ${systemReduces}`);
		assert.equal(cameraMotion(false).animate, false);
	}
});

test('without animations the map jumps to a place instead of flying', () => {
	const calls = [];
	const map = {
		flyTo: ({ essential }) => calls.push(['fly', essential]),
		jumpTo: () => calls.push(['jump']),
		fitBounds: (bounds, { animate }) => calls.push(['fit', animate]),
	};
	const place = { lat: 52, lng: 21, zoom: 10 };

	for (const choice of ['on', 'off']) {
		prefer(choice, choice === 'on');
		moveTo(map, place);
		fitPoints(map, [place]);
	}
	assert.deepEqual(calls, [['fly', true], ['fit', true], ['jump'], ['fit', false]]);
});
