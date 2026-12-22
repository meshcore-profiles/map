import test from 'node:test';
import assert from 'node:assert/strict';
import { global, poland } from '../../../apps/web/config/sites.js';
import { regionForLocale, SITES, toMaplibreView } from '../src/sites.js';

test('a site defines its default view and the server config reuses it', () => {
	assert.deepEqual(toMaplibreView(SITES.pl.defaultView), { center: [19.325, 52.1537], zoom: 6 });

	assert.deepEqual(poland.defaultView, SITES.pl.defaultView);
	assert.equal(global.brandNameHtml, SITES.all.brandName);
	assert.equal(poland.brandNameHtml, 'MeshCore <strong>Polska</strong>');
});

test('the phone region picks the scope of the map like the host picks the site', () => {
	const cases = { 'pl-PL': 'pl', 'en-PL': 'pl', pl_PL: 'pl', pl: 'pl', 'pl-Latn-PL': 'pl', 'en-US': 'all', 'pl-DE': 'all', en: 'all', 'de-DE': 'all', 'en-u-ca-gregory': 'all', 'pl-u-ca-gregory': 'pl', '': 'all' };
	for (const [tag, expected] of Object.entries(cases)) assert.equal(regionForLocale(tag), expected, tag);
	assert.equal(regionForLocale(undefined), 'all');
});
