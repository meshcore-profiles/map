import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_ZOOM, MIN_ZOOM, WHEEL_ZOOM_PER_NOTCH, zoomAtPointer } from '../src/wheel-zoom.js';

const view = { center: [19.325, 52.1537], zoom: 7 };

test('rolling up zooms in, rolling down zooms out', () => {
	assert.equal(zoomAtPointer(view, 1, { x: 0, y: 0 }).zoom, 7 + WHEEL_ZOOM_PER_NOTCH);
	assert.equal(zoomAtPointer(view, -2, { x: 0, y: 0 }).zoom, 7 - 2 * WHEEL_ZOOM_PER_NOTCH);
});

test('the middle of the map keeps its center', () => {
	const next = zoomAtPointer(view, 1, { x: 0, y: 0 });

	assert.ok(Math.abs(next.center[0] - view.center[0]) < 1e-9);
	assert.ok(Math.abs(next.center[1] - view.center[1]) < 1e-9);
});

test('the center moves toward the pointer when zooming in and back when zooming out', () => {
	const pointer = { x: 120, y: -80 };
	const zoomedIn = zoomAtPointer(view, 2, pointer);

	assert.ok(zoomedIn.center[0] > view.center[0]);
	assert.ok(zoomedIn.center[1] > view.center[1]);

	const back = zoomAtPointer(zoomedIn, -2, pointer);

	assert.ok(Math.abs(back.center[0] - view.center[0]) < 1e-9);
	assert.ok(Math.abs(back.center[1] - view.center[1]) < 1e-9);
});

test('the zoom stays within the limits', () => {
	assert.equal(zoomAtPointer({ ...view, zoom: MAX_ZOOM }, 3, { x: 10, y: 10 }).zoom, MAX_ZOOM);
	assert.equal(zoomAtPointer({ ...view, zoom: MIN_ZOOM }, -3, { x: 10, y: 10 }).zoom, MIN_ZOOM);
	assert.deepEqual(zoomAtPointer({ ...view, zoom: MAX_ZOOM }, 3, { x: 10, y: 10 }).center, view.center);
});
