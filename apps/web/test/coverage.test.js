import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from '../test-utils/browser-modules.js';

const STORAGE_KEY = 'coverageToolState';
const FORM = { txHeight: '12', rxHeight: '3', freq: '868.5', resolution: 'fast', margin: '4', erp: '20', sf: '10', bw: '125' };
const ORIGIN = { lat: 52.1, lng: 21.2, label: null, type: null, key: null };

const stored = new Map();
Object.defineProperty(globalThis, 'localStorage', {
	value: {
		getItem: key => stored.get(key) ?? null,
		setItem: (key, value) => stored.set(key, value),
		removeItem: key => stored.delete(key),
	},
});
globalThis.window = { MAP_CONFIG: { languageCode: 'en', i18n: {}, features: { coverage: true } }, addEventListener: () => undefined };

let elements = {};
Object.assign(globalThis.document, {
	getElementById: id => elements[id] ??= Object.assign(createElement(), { value: '', hidden: true }),
	addEventListener: () => undefined,
	body: { append: () => undefined },
});

const { initCoverageTool } = await import('../public/js/coverage.js');

const openPage = () => {
	elements = {};
	initCoverageTool({ map: {}, overlays: {}, setPicker: () => undefined, getNodes: () => [], getLayerStyle: () => 'tiles' });
};

const savedForm = () => JSON.parse(stored.get(STORAGE_KEY));

test('the saved form survives every reload, not only the first', () => {
	stored.set(STORAGE_KEY, JSON.stringify({ origin: ORIGIN, ...FORM }));

	openPage();
	openPage();

	assert.equal(elements['coverage-freq'].value, FORM.freq);
	assert.equal(elements['coverage-resolution'].value, FORM.resolution);
	assert.deepEqual(savedForm(), { origin: ORIGIN, ...FORM });
});

test('the margin saved by earlier versions is read under its old name', () => {
	const { margin, ...rest } = FORM;
	stored.set(STORAGE_KEY, JSON.stringify({ origin: ORIGIN, ...rest, terrainMargin: margin }));

	openPage();

	assert.equal(elements['coverage-terrain-margin'].value, margin);
	assert.equal(savedForm().margin, margin);
});
