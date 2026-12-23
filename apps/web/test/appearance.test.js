import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createElement } from '../test-utils/browser-modules.js';

const stored = new Map();
globalThis.localStorage = {
	getItem: key => stored.get(key) ?? null,
	setItem: (key, value) => stored.set(key, value),
	removeItem: key => stored.delete(key),
};

const { initAppearanceSettings } = await import('../public/js/appearance.js');
const { APPEARANCE_KEY } = await import('../public/js/preferences.js');

const createControl = (name, type, value = '') => {
	const control = Object.assign(createElement(), { type, value });
	control.dataset.appearance = name;
	return control;
};

const setup = () => {
	const root = createElement();
	globalThis.document.documentElement = root;
	const controls = {
		header: createControl('header', 'checkbox', 'docked'),
		site: createControl('accent', 'radio'),
		green: createControl('accent', 'radio', 'green'),
		corners: createControl('corners', 'select-one'),
	};
	initAppearanceSettings(Object.values(controls));

	return {
		...controls,
		applied: root.dataset,
		saved: () => JSON.parse(stored.get(APPEARANCE_KEY) ?? 'null'),
		change: (control, state) => Object.assign(control, state).dispatch('change'),
	};
};

beforeEach(() => stored.clear());

test('a choice is shown at once and saved, and the default look leaves nothing behind', () => {
	const { header, site, green, corners, applied, saved, change } = setup();

	change(header, { checked: true });
	change(green, { checked: true });
	change(corners, { value: 'sharp' });
	assert.deepEqual({ ...applied }, { header: 'docked', accent: 'green', corners: 'sharp' });
	assert.deepEqual(saved(), { header: 'docked', accent: 'green', corners: 'sharp' });

	change(header, { checked: false });
	change(site, { checked: true });
	change(corners, { value: '' });
	assert.deepEqual({ ...applied }, {});
	assert.equal(saved(), null);
});

test('the controls show what was saved', () => {
	const fresh = setup();
	assert.deepEqual([fresh.header.checked, fresh.site.checked, fresh.green.checked, fresh.corners.value], [false, true, false, '']);

	stored.set(APPEARANCE_KEY, JSON.stringify({ header: 'docked', accent: 'green', corners: 'slight' }));
	const { header, site, green, corners } = setup();
	assert.deepEqual([header.checked, site.checked, green.checked, corners.value], [true, false, true, 'slight']);
});
