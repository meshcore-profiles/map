import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement, createEventTarget } from '../test-utils/browser-modules.js';

const page = createEventTarget();
const frame = createEventTarget();
const doc = { addEventListener: page.on, activeElement: null };
globalThis.document = doc;
globalThis.window = { addEventListener: frame.on };

const { initDropdown } = await import('../public/js/dropdown.js');

const setup = () => {
	const inside = {};
	const toggle = Object.assign(createElement(), { contains: element => element === toggle, focus: () => { doc.activeElement = toggle; } });
	const menu = Object.assign(createElement(), { hidden: true, contains: element => element === inside });
	let positioned = 0;
	const { close } = initDropdown({ toggle, menu, position: () => { positioned++; } });
	doc.activeElement = null;

	return { inside, toggle, menu, close, positioned: () => positioned, expanded: () => toggle.attributes['aria-expanded'] };
};

test('the button opens and closes the menu', () => {
	const { toggle, menu, positioned, expanded } = setup();

	toggle.dispatch('click');
	assert.equal(menu.hidden, false);
	assert.equal(expanded(), 'true');
	assert.equal(positioned(), 1);

	toggle.dispatch('click');
	assert.equal(menu.hidden, true);
	assert.equal(expanded(), 'false');
});

test('Escape closes the menu and gives the focus back to the button', () => {
	const { inside, toggle, menu } = setup();

	toggle.dispatch('click');
	doc.activeElement = inside;
	menu.dispatch('keydown', { key: 'Escape' });
	assert.equal(menu.hidden, true);
	assert.equal(doc.activeElement, toggle);
});

test('a click or focus elsewhere closes the menu without taking the focus', () => {
	for (const type of ['click', 'focusin']) {
		const { inside, toggle, menu } = setup();
		const elsewhere = {};

		toggle.dispatch('click');
		page.fire(type, { target: inside });
		assert.equal(menu.hidden, false);

		doc.activeElement = elsewhere;
		page.fire(type, { target: elsewhere });
		assert.equal(menu.hidden, true);
		assert.equal(doc.activeElement, elsewhere);
	}
});

test('only an open menu follows the size of the window', () => {
	const { toggle, positioned } = setup();

	frame.fire('resize');
	assert.equal(positioned(), 0);

	toggle.dispatch('click');
	frame.fire('resize');
	assert.equal(positioned(), 2);
});
