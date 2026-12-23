import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import ejs from 'ejs';
import modules from '../utils/modules.js';

const VIEW = path.join(import.meta.dirname, '../views/embed.ejs');

const render = points => ejs.renderFile(VIEW, {
	points,
	modules,
	cover: false,
	basemaps: { forbidden: [] },
	site: { theme: 'global' },
	languageCode: 'en',
	i18nBundle: {},
	cspNonce: 'nonce',
	t: key => key,
	lp: to => to,
});

test('a node name from the address cannot end the script it is written into', async () => {
	const points = [{ k: 'a'.repeat(64), n: '</script><img src=x>', t: 'repeater', a: 52, o: 21 }];
	const html = await render(points);
	const [, json] = (/id="embed-points">(.*?)<\/script>/s).exec(html);

	assert.ok(!html.includes('<img'));
	assert.deepEqual(JSON.parse(json), points);
});

test('the import map comes before the preloads, and those before the entry', async () => {
	const html = await render([]);
	const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)];

	assert.deepEqual(preloads.map(([, url]) => url), modules.preloads['/js/embed.js']);
	assert.ok(html.indexOf('type="importmap"') < preloads[0].index);
	assert.ok(preloads.at(-1).index < html.indexOf('src="/js/embed.js"'));
});
