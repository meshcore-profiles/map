import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, createEventTarget } from '../test-utils/browser-modules.js';

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });

const { initMapCompass } = await import('../public/js/map-compass.js');

const setup = () => {
	const button = createElement();
	const camera = { bearing: 0, pitch: 0 };
	const map = createEventTarget({
		getBearing: () => camera.bearing,
		getPitch: () => camera.pitch,
		easeTo({ bearing = camera.bearing, pitch = camera.pitch }) {
			Object.assign(camera, { bearing, pitch });
			this.fire('rotate');
			this.fire('pitch');
		},
	});
	initMapCompass({ map, button });

	return { map, button, camera };
};

test('the compass is shown while the map is turned or tilted', () => {
	const { map, button } = setup();
	assert.equal(button.hidden, true);

	map.easeTo({ bearing: 90 });
	assert.equal(button.hidden, false);
	assert.match(button.querySelector('svg').style.transform, /rotateZ\(-90\.0deg\)/);

	map.easeTo({ bearing: 0, pitch: 60 });
	assert.equal(button.hidden, false);
	map.easeTo({ pitch: 0 });
	assert.equal(button.hidden, true);
});

test('the first click turns the map north, the next one shows it from above', () => {
	const { map, button, camera } = setup();
	map.easeTo({ bearing: -120, pitch: 60 });

	button.dispatch('click');
	assert.deepEqual(camera, { bearing: 0, pitch: 60 });
	button.dispatch('click');
	assert.deepEqual(camera, { bearing: 0, pitch: 0 });
	assert.equal(button.hidden, true);
});
