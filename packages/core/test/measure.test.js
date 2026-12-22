import test from 'node:test';
import assert from 'node:assert/strict';
import { MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel } from '../src/measure.js';

test('measurement point labels follow the mode and fall back to the name', () => {
	const point = { key: 'abcdef0123456789abcdef', name: 'Node', fallback: 'Point 1' };
	assert.equal(measurePointLabel({ ...point, mode: 'name' }), 'Node');
	assert.equal(measurePointLabel({ ...point, mode: '2' }), 'abcd');
	assert.equal(measurePointLabel({ mode: '2', name: '', fallback: 'Point 1' }), 'Point 1');
	assert.ok(MEASURE_LABEL_MODES.every(mode => !measureLabelModeKey(mode).endsWith('undefined')));
});
