import test from 'node:test';
import assert from 'node:assert/strict';
import httpError from '../utils/httpError.js';

test('the API gets its errors as JSON', () => {
	const sent = {};
	const res = {
		req: { originalUrl: '/api/v1/nodes' },
		locals: { t: key => key },
		status(status) {
			sent.status = status;
			return this;
		},
		set() {
			return this;
		},
		json: body => { sent.json = body; },
	};
	httpError(res, 429);

	assert.equal(sent.status, 429);
	assert.deepEqual(sent.json, { success: false, status: 429, message: 'error:http.429.message' });
});
