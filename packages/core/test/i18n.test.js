import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, pluralCategory } from '../src/i18n.js';

test('texts are looked up by namespace, filled in and put into the right plural form', () => {
	const bundle = { common: { days_one: '{{count}} dzien', days_few: '{{count}} dni (few)', days_many: '{{count}} dni', days_other: '{{count}} dnia', hello: 'Czesc {{name}}', plain: 'Razem: {{count}}' }, map: { a: { b: 'x' } } };
	const { t } = createI18n({ getBundle: () => bundle, getLanguage: () => 'pl' });
	assert.equal(t('hello', { name: 'Ala' }), 'Czesc Ala');
	assert.equal(t('map:a.b'), 'x');
	assert.equal(t('map:missing'), 'map:missing');
	assert.deepEqual([1, 2, 5, 12, 22, 1.5].map(count => t('days', { count })), ['1 dzien', '2 dni (few)', '5 dni', '12 dni', '22 dni (few)', '1.5 dnia']);
	assert.equal(t('plain', { count: 3 }), 'Razem: 3');
	assert.deepEqual([0, 1, 2].map(count => pluralCategory('en', count)), ['other', 'one', 'other']);
});
