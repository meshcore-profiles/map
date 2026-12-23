import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from '../test-utils/browser-modules.js';

const TEXTS = { places: 'Places', placesSource: 'Photon', searchingPlaces: 'Searching...', placesFailed: 'Failed.', noResults: 'Nothing found.' };
const MAP_CONFIG = { languageCode: 'pl', i18n: { map: { search: TEXTS } } };
const NODE = { adv_name: 'Piła | RAK3401', public_key: 'a8439964f2'.padEnd(64, '0'), type: 2, status: 'recent' };
const TOWN = { properties: { name: 'Piła', country: 'Polska', type: 'city' }, geometry: { coordinates: [16.74, 53.15] } };

const elements = Object.fromEntries(['search-form', 'search-input', 'search-results'].map(id => [id, createElement()]));
const [form, input, list] = Object.values(elements);
form.getBoundingClientRect = () => ({ bottom: 50, left: 0, right: 300, width: 300 });
Object.assign(list, {
	contains: () => false,
	querySelectorAll: () => [...list.innerHTML.matchAll(/data-index/g)].map(() => ({ ...createElement(), scrollIntoView: () => undefined })),
});
input.blur = () => undefined;
const links = [];
let page = null;
Object.assign(globalThis.document, {
	getElementById: id => elements[id],
	addEventListener: () => undefined,
	activeElement: input,
	head: { append: link => links.push(link) },
});
globalThis.window = { MAP_CONFIG, innerWidth: 1000, addEventListener: () => undefined };

const { PLACE_SEARCH_DELAY_MS } = await import('/core/places.js');
const { initSearch } = await import('../public/js/search.js');

const flush = () => new Promise(resolve => setImmediate(resolve));

const setup = (t, linkedQuery = '') => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	t.mock.method(console, 'error', () => undefined);
	const requests = [];
	t.mock.method(globalThis, 'fetch', url => new Promise((resolve, reject) => {
		requests.push({
			query: new URL(url).searchParams.get('q'),
			answer: features => resolve({ ok: true, json: async () => ({ features }) }),
			fail: () => reject(new Error('offline')),
		});
	}));

	const own = createElement();
	input.addEventListener = own.addEventListener;
	page = createElement();
	globalThis.document.addEventListener = page.addEventListener;
	const reported = [];
	const selected = [];
	const search = initSearch({
		linkedQuery,
		getNodes: () => [NODE],
		getNear: () => ({ lat: 52, lng: 19, zoom: 6 }),
		onSelect: node => selected.push(node),
		onSelectPlace: () => undefined,
		onQueryChange: () => reported.push(search.getQuery()),
	});

	return {
		requests, reported, selected, search,
		press: key => own.dispatch('keydown', { key, preventDefault: () => undefined }),
		type(text) {
			input.value = text;
			own.dispatch('input', {});
		},
		pause: () => t.mock.timers.tick(PLACE_SEARCH_DELAY_MS),
	};
};

test('the search for places is announced at once and ends with what was found', async t => {
	const { requests, type, pause } = setup(t);

	type('pił');
	assert.equal(list.hidden, false);
	assert.match(list.innerHTML, /RAK3401/);
	assert.match(list.innerHTML, /Searching\.\.\./);
	assert.equal(requests.length, 0);

	pause();
	requests[0].answer([TOWN]);
	await flush();
	assert.doesNotMatch(list.innerHTML, /Searching/);
	assert.match(list.innerHTML, /<b>Pił<\/b>a<\/h6>\s*<div class="search-area">Polska/);
});

test('while typing on, only the places that still match stay', async t => {
	const { requests, type, pause } = setup(t);
	type('pił');
	pause();
	requests[0].answer([TOWN]);
	await flush();

	type('piła');
	assert.match(list.innerHTML, /Polska/);
	assert.match(list.innerHTML, /Searching/);

	type('szczecin');
	assert.doesNotMatch(list.innerHTML, /Polska/);
	pause();
	assert.deepEqual(requests.map(({ query }) => query), ['pił', 'szczecin']);
});

test('finding nothing and a failure are both told', async t => {
	const { requests, type, pause } = setup(t);
	type('qwxyz');
	pause();
	requests[0].answer([]);
	await flush();
	assert.match(list.innerHTML, /Nothing found\./);
	assert.doesNotMatch(list.innerHTML, /Places/);

	type('piła');
	pause();
	requests[1].fail();
	await flush();
	assert.match(list.innerHTML, /RAK3401/);
	assert.match(list.innerHTML, /Failed\./);
	assert.equal(list.hidden, false);
});

test('a key or a cleared field starts no search for places', t => {
	const { requests, type, pause } = setup(t);
	type('a8439964f2');
	pause();
	assert.equal(requests.length, 0);
	assert.doesNotMatch(list.innerHTML, /Searching/);

	type('');
	assert.equal(list.hidden, true);
});

test('the address learns of the text once, after a pause in typing, and of its removal', t => {
	const { reported, search, type } = setup(t);
	type('wa');
	type('pił');
	assert.deepEqual(reported, []);

	t.mock.timers.tick(1000);
	search.clear();
	t.mock.timers.tick(1000);
	assert.deepEqual(reported, ['pił', '']);
});

test('the text of a link is searched for once the nodes are here, also without the focus', async t => {
	globalThis.document.activeElement = null;
	const { requests, search, pause } = setup(t, 'piła');
	assert.equal(search.getQuery(), 'piła');

	search.runLinkedQuery();
	pause();
	requests[0].answer([TOWN]);
	await flush();
	assert.match(list.innerHTML, /Polska/);
});

test('what was typed while the nodes were loading wins over the text of a link', t => {
	const { search, type, pause } = setup(t, 'piła');
	type('a8439964f2');
	search.runLinkedQuery();
	pause();

	assert.equal(search.getQuery(), 'a8439964f2');
	assert.doesNotMatch(list.innerHTML, /Searching/);
});

test('an empty field shows the key of the open node, which is no query', t => {
	const { requests, selected, search, type, press, pause } = setup(t);
	const blur = t.mock.method(input, 'blur');
	search.setOpenNode(NODE);
	assert.equal(blur.mock.callCount(), 1);
	search.refresh();
	pause();
	assert.equal(input.value, NODE.public_key);
	assert.equal(search.getQuery(), '');
	assert.equal(list.hidden, true);
	assert.equal(requests.length, 0);

	press('Enter');
	assert.deepEqual(selected, [NODE]);

	search.setOpenNode({ ...NODE, public_key: 'b'.repeat(64) });
	assert.equal(input.value, 'b'.repeat(64));
	search.setOpenNode(null);
	assert.equal(input.value, '');

	type('piła');
	search.setOpenNode(NODE);
	search.setOpenNode(null);
	assert.equal(input.value, 'piła');
});

test('a node opened right after typing is not followed by the report of the text', t => {
	const { reported, search, type } = setup(t);
	type('piła');
	search.setOpenNode(NODE);
	t.mock.timers.tick(1000);
	assert.deepEqual(reported, []);
});

test('a new set of nodes refreshes an open list and leaves a closed one alone', t => {
	const { search, type, press } = setup(t);
	type('piła');
	search.refresh();
	assert.equal(list.hidden, false);

	globalThis.document.activeElement = null;
	press('Escape');
	search.refresh();
	assert.equal(list.hidden, true);
});

test('screen readers are told whether the list is open and which result is active', t => {
	const { type, press } = setup(t);
	type('piła');
	assert.equal(input.attributes['aria-expanded'], 'true');
	assert.equal(input.attributes['aria-activedescendant'], 'search-result-0');

	press('Escape');
	assert.equal(input.attributes['aria-expanded'], 'false');
	assert.equal(input.attributes['aria-activedescendant'], '');
});

test('Shift alone goes to the search, as a part of a shortcut it does not', t => {
	setup(t);
	const focus = t.mock.fn();
	input.focus = focus;
	globalThis.document.activeElement = null;
	const press = (type, key, extra) => page.dispatch(type, { key, ...extra });

	press('keydown', 'Shift');
	press('keydown', 'Tab');
	press('keyup', 'Tab');
	press('keyup', 'Shift');
	press('keydown', 'Shift');
	page.dispatch('pointerdown', {});
	press('keyup', 'Shift');
	press('keydown', 'Shift', { altKey: true });
	press('keyup', 'Shift');
	assert.equal(focus.mock.callCount(), 0);

	press('keydown', 'Shift');
	press('keyup', 'Shift');
	assert.equal(focus.mock.callCount(), 1);
});

test('the connection is prepared once per page, for the first name', t => {
	links.length = 0;
	const { type } = setup(t);
	type('a8439964f2');
	assert.equal(links.length, 0);

	type('pił');
	type('piła');
	assert.deepEqual(links.map(({ rel, href, crossOrigin }) => [rel, href, crossOrigin]), [['preconnect', 'https://photon.komoot.io', 'anonymous']]);
});
