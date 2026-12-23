import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const ICONS_DIR = path.join(import.meta.dirname, '../public/icons');
const TAG = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;

// A browser drops a whole sprite over one XML error, and with it every icon of the page.
test('the icons are well-formed XML', () => {
	for (const file of readdirSync(ICONS_DIR).filter(name => name.endsWith('.svg'))) {
		const source = readFileSync(path.join(ICONS_DIR, file), 'utf8').replace(/<\?xml[^>]*\?>|<!--[\s\S]*?-->/g, '');
		const open = [];
		for (const [tag, closing, name, , selfClosing] of source.matchAll(TAG)) {
			if (closing) assert.equal(open.pop(), name, `${file}: ${tag}`);
			else if (!selfClosing) open.push(name);
		}

		assert.deepEqual(open, [], file);
		assert.doesNotMatch(source.replace(TAG, ''), /[<>]/, file);
	}
});
