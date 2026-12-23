import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, createEventTarget } from '../test-utils/browser-modules.js';

const MAP_CONFIG = { languageCode: 'en', i18n: {} };
globalThis.window = { MAP_CONFIG };

const { markCopied } = await import('../public/js/copy-feedback.js');
const { initMapMenu } = await import('../public/js/map-menu.js');

const shownIn = row => ({ text: row.querySelector('span').textContent, copied: row.querySelector('button').dataset.copyValue });

const setup = () => {
	const page = createElement();
	const elements = Object.fromEntries(['map-menu', 'map-menu-name', 'map-menu-place'].map(id => [id, createElement()]));
	const menu = elements['map-menu'];
	const buttons = Object.fromEntries(['coverage', 'profileTo'].map(action => {
		const button = Object.assign(createElement(), { focus: () => undefined });
		button.dataset.action = action;
		return [action, button];
	}));
	Object.assign(menu, { offsetWidth: 220, offsetHeight: 200, hidden: true, querySelectorAll: () => Object.values(buttons), contains: target => target === menu });
	Object.assign(globalThis.document, { getElementById: id => elements[id], addEventListener: page.addEventListener });
	globalThis.window = { MAP_CONFIG, innerWidth: 1000, innerHeight: 600, addEventListener: () => undefined };

	const map = createEventTarget({ project: ({ lng, lat }) => ({ x: lng, y: lat }) });
	const ran = [];
	let hasStart = false;
	const { open } = initMapMenu({
		map,
		getPoint: ({ lngLat: { lng, lat } }) => ({ lat, lng, label: null }),
		actions: { coverage: { run: point => ran.push(point) }, profileTo: { isShown: () => hasStart, run: () => undefined } },
	});

	return {
		map, page, menu, buttons, ran, open,
		nameRow: elements['map-menu-name'],
		placeRow: elements['map-menu-place'],
		start: () => { hasStart = true; },
		rightClick: (x, y, ground = { lng: x, lat: y }) => map.fire('contextmenu', { lngLat: ground, point: { x, y }, originalEvent: { clientX: x, clientY: y } }),
	};
};

test('a right click opens the menu for its place, inside the window', () => {
	const { menu, nameRow, placeRow, buttons, rightClick, start } = setup();

	rightClick(20, 50);
	assert.equal(menu.hidden, false);
	assert.equal(nameRow.hidden, true);
	assert.deepEqual(shownIn(placeRow), { text: '50.00000, 20.00000', copied: '50.00000, 20.00000' });
	assert.deepEqual([menu.style.left, menu.style.top], ['20px', '50px']);
	assert.equal(buttons.profileTo.hidden, true);

	start();
	rightClick(990, 590);
	assert.deepEqual([menu.style.left, menu.style.top], ['772px', '392px']);
	assert.equal(buttons.profileTo.hidden, false);
});

test('an action gets the place and closes the menu', () => {
	const { menu, buttons, ran, rightClick } = setup();

	rightClick(20, 50);
	buttons.coverage.dispatch('click');
	assert.deepEqual(ran, [{ lat: 50, lng: 20, label: null }]);
	assert.equal(menu.hidden, true);
});

test('a node shows its name and public key to copy, any other named place its coordinates', () => {
	const { open, nameRow, placeRow } = setup();
	const key = '0123456789'.repeat(6) + 'abcd';

	open({ lat: 51, lng: 21, label: 'Tower', key }, { x: 20, y: 50 });
	assert.equal(nameRow.hidden, false);
	assert.deepEqual(shownIn(nameRow), { text: 'Tower', copied: 'Tower' });
	assert.deepEqual(shownIn(placeRow), { text: '0123456789...456789abcd', copied: key });

	open({ lat: 51, lng: 21, label: 'Town' }, { x: 20, y: 50 });
	assert.deepEqual(shownIn(nameRow), { text: 'Town', copied: 'Town' });
	assert.deepEqual(shownIn(placeRow), { text: '51.00000, 21.00000', copied: '51.00000, 21.00000' });
});

test('the check mark of the last copy is gone when the menu opens again', () => {
	const { placeRow, rightClick } = setup();
	const button = placeRow.querySelector('button');

	rightClick(20, 50);
	markCopied(button);
	assert.ok(button.classes.has('copied'));

	rightClick(30, 50);
	assert.ok(!button.classes.has('copied'));
});

test('there is no menu in the sky, and it closes on a press elsewhere or when the map moves', () => {
	const { map, menu, page, rightClick } = setup();

	rightClick(20, 50, { lng: 20, lat: 300 });
	assert.equal(menu.hidden, true);

	rightClick(20, 50);
	page.dispatch('pointerdown', { target: menu });
	assert.equal(menu.hidden, false);
	page.dispatch('pointerdown', { target: page });
	assert.equal(menu.hidden, true);

	rightClick(20, 50);
	map.fire('movestart');
	assert.equal(menu.hidden, true);
});
