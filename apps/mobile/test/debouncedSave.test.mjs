import test from 'node:test';
import assert from 'node:assert/strict';
import { createDebouncedSave } from '../src/state/debouncedSave.js';

test('only the latest of quick changes is saved, once they pause', t => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const saved = [];
	const { schedule } = createDebouncedSave(value => saved.push(value), 300);

	schedule('a');
	t.mock.timers.tick(299);
	schedule('b');
	t.mock.timers.tick(299);
	assert.deepEqual(saved, []);

	t.mock.timers.tick(1);
	assert.deepEqual(saved, ['b']);
});

test('a waiting change is saved at once on flush, and only one time', t => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const saved = [];
	const { schedule, flush } = createDebouncedSave(value => saved.push(value), 300);

	flush();
	assert.deepEqual(saved, []);

	schedule(null);
	flush();
	flush();
	t.mock.timers.tick(1000);
	assert.deepEqual(saved, [null]);
});
