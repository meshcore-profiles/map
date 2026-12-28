import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import ejs from 'ejs';
import { createElement } from '../test-utils/browser-modules.js';

const readRoot = file => readFileSync(path.join(import.meta.dirname, '../../..', file), 'utf8');

globalThis.window = { MAP_CONFIG: { languageCode: 'en', i18n: {} } };

const { setNumberLanguage } = await import('/core/format.js');
const { t } = await import('../public/js/i18n.js');
const { initRegionWarning } = await import('../public/js/region-warning.js');

const TEXTS = readRoot('apps/web/views/index.ejs').match(/<p id="region-warning-text"[\s\S]*?<p id="region-warning-text-unknown">.*?<\/p>/)[0];

const useLanguage = language => {
	globalThis.window.MAP_CONFIG = { languageCode: language, i18n: { map: JSON.parse(readRoot(`locales/${language}/map.json`)) } };
	setNumberLanguage(language);
};

const answerWith = (headers, status = 200) => async () => new Response(null, { status, headers });

const setup = fetchStub => {
	const elements = {};
	globalThis.document = {
		getElementById: id => elements[id] ??= Object.assign(createElement(), { hidden: true, focus: () => undefined }),
		addEventListener: () => undefined,
	};
	globalThis.fetch = fetchStub;

	return { elements, warning: initRegionWarning({ apiUrl: region => `/nodes?region=${region}` }) };
};

const open = async fetchStub => {
	const { elements, warning } = setup(fetchStub);
	const answer = warning.confirm('all');
	while (elements['region-warning-overlay'].hidden) await new Promise(resolve => { setImmediate(resolve); });

	return { elements, answer };
};

for (const [language, size, unknown] of [
	['pl', 'około 1,5 MB', 'Nie można oszacować rozmiaru'],
	['en', 'about 1.5 MB', 'can\'t be estimated'],
]) {
	test(`a known size is shown in a readable unit (${language})`, async () => {
		useLanguage(language);
		const { elements } = await open(answerWith({ 'Content-Length': String(1.5 * 1024 * 1024) }));

		assert.equal(elements['region-warning-size'].textContent, size);
		assert.equal(elements['region-warning-text'].hidden, false);
		assert.equal(elements['region-warning-text-unknown'].hidden, true);
	});

	test(`the page holds both messages (${language})`, () => {
		useLanguage(language);
		const html = ejs.render(TEXTS, { t }, { escape: String });

		assert.ok(html.includes('<span id="region-warning-size"></span>'));
		assert.ok(html.includes(unknown));
	});
}

for (const [name, fetchStub] of [
	['a failed request', async () => { throw new TypeError('Failed to fetch'); }],
	['an answer without a size', answerWith({})],
	['an error answer, whose length is not the size of the data', answerWith({ 'Content-Length': '90' }, 503)],
]) {
	test(`${name} shows the message without a size`, async () => {
		const { elements } = await open(fetchStub);

		assert.equal(elements['region-warning-text'].hidden, true);
		assert.equal(elements['region-warning-text-unknown'].hidden, false);
	});
}

test('only the confirm button agrees to the download', async () => {
	const canceled = await open(answerWith({}));
	canceled.elements['region-warning-cancel'].dispatch('click');
	assert.equal(await canceled.answer, false);

	const confirmed = await open(answerWith({}));
	confirmed.elements['region-warning-confirm'].dispatch('click');
	assert.equal(await confirmed.answer, true);
});
