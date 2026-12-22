import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIENT_ICON, clientIconFontSize, clientIconSvg, escapeHtml, formatBytes, getColorForName, getNameIconLabel, resolveNodeByQuery, truncateKey } from '../src/node-utils.js';

test('node-utils', () => {
	assert.equal(escapeHtml('<a href="x">&\'</a>'), '&#60;a href=&#34;x&#34;&#62;&#38;&#39;&#60;/a&#62;');
	assert.equal(truncateKey('0123456789abcdefghij0123456789', 4), '0123...6789');
	assert.equal(formatBytes(1536), '1.5 KB');
	assert.equal(getNameIconLabel('Foo Bar'), 'FB');
	assert.equal(getNameIconLabel('🛰 Sat'), '🛰S');
	assert.equal(getNameIconLabel('𝗠esh'), '𝗠');
	assert.equal(getNameIconLabel('   '), '');
	assert.match(clientIconSvg('🛰', 'red'), /<text[^>]*>🛰<\/text>/u);
	assert.ok(!clientIconSvg('<', 'red').includes('><</text>'));
	assert.equal(clientIconFontSize('🐱'), CLIENT_ICON.emojiFontSize);
	assert.equal(clientIconFontSize('FB'), CLIENT_ICON.fontSize);
	const nodes = [{ adv_name: 'Alpha', public_key: 'ab12' }, { adv_name: 'Beta', public_key: 'cd34' }];
	assert.equal(resolveNodeByQuery('CD', nodes), nodes[1]);
	// An exact name wins over the start of a key, which wins over a part of a name, wherever each of them stands in the list.
	const ranked = [{ adv_name: 'my ab node', public_key: '0001' }, { adv_name: 'Other', public_key: 'ab02' }, { adv_name: 'AB', public_key: '0003' }];
	assert.equal(resolveNodeByQuery(' ab ', ranked), ranked[2]);
	assert.equal(resolveNodeByQuery('ab', ranked.slice(0, 2)), ranked[1]);
	assert.equal(resolveNodeByQuery('ab', ranked.slice(0, 1)), ranked[0]);
	assert.equal(resolveNodeByQuery('zz', ranked), null);
	assert.equal(resolveNodeByQuery('', nodes), null);
});

test('getColorForName: the color comes from the name and does not change between versions', () => {
	assert.deepEqual(['', 'a', 'Repeater 🛰', 'Zażółć gęślą', 'Node 12345'].map(name => getColorForName(name)), [61, 340, 10, 212, 118].map(hue => `hsl(${hue}deg, 60%, 50%)`));
});
