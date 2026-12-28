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
	const motionPreference = Object.assign(createElement(), { matches: false });
	globalThis.matchMedia = () => motionPreference;
	let resizes = 0;
	const controls = {
		header: createControl('header', 'checkbox', 'docked'),
		site: createControl('accent', 'radio'),
		green: createControl('accent', 'radio', 'green'),
		corners: createControl('corners', 'select-one'),
		panels: createControl('panels', 'select-one'),
		scheme: createControl('scheme', 'select-one'),
		density: createControl('density', 'select-one'),
		iconSize: createControl('iconSize', 'select-one'),
		clusterSize: createControl('clusterSize', 'select-one'),
		clusterStyle: createControl('clusterStyle', 'select-one'),
		nameSize: createControl('nameSize', 'select-one'),
		motion: createControl('motion', 'select-one'),
		counts: createControl('counts', 'select-one'),
	};
	initAppearanceSettings(Object.values(controls), () => resizes++);

	return {
		...controls,
		applied: root.dataset,
		motionPreference,
		reduced: () => root.classList.contains('reduce-motion'),
		resizes: () => resizes,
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

test('opaque panels carry over from the old switch and only size changes affect marker layout', () => {
	stored.set(APPEARANCE_KEY, JSON.stringify({ panels: 'solid', counts: 'hidden' }));
	const ui = setup();
	assert.equal(ui.panels.value, 'solid');
	assert.equal(ui.counts.value, 'hidden');
	const settings = { scheme: 'navy', panels: 'subtle', density: 'compact', clusterStyle: 'outlined', counts: 'plain' };
	for (const [name, value] of Object.entries(settings)) ui.change(ui[name], { value });
	assert.equal(ui.resizes(), 0);

	ui.change(ui.iconSize, { value: 'large' });
	ui.change(ui.clusterSize, { value: 'small' });
	ui.change(ui.nameSize, { value: 'large' });
	assert.equal(ui.resizes(), 3);
	assert.deepEqual(ui.saved(), { ...settings, iconSize: 'large', clusterSize: 'small', nameSize: 'large' });
	const restored = setup();
	assert.equal(restored.resizes(), 1);
	for (const [name, value] of Object.entries(ui.saved())) assert.equal(restored[name].value, value);
});

test('interface motion follows live system changes unless the user overrides it', () => {
	const { motionPreference, motion, change, reduced } = setup();
	assert.equal(reduced(), false);
	change(motionPreference, { matches: true });
	assert.equal(reduced(), true);
	change(motion, { value: 'on' });
	assert.equal(reduced(), false);
	change(motion, { value: '' });
	assert.equal(reduced(), true);
	change(motion, { value: 'off' });
	change(motionPreference, { matches: false });
	assert.equal(reduced(), true);
});
