import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAndroidIntentUrl, isAndroid, isMapLink } from '../src/app-link.js';

test('the app is offered for shared map links on Android', () => {
	const key = 'a'.repeat(64);
	assert.equal(isAndroid('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130'), true);
	assert.equal(isAndroid('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), false);
	assert.equal(isMapLink(`?node=${key}`), true);
	assert.equal(isMapLink('?lat=50.1&lon=19.9&zoom=9'), true);
	assert.equal(isMapLink(''), false);
	assert.equal(isMapLink('?node=short'), false);

	assert.equal(
		buildAndroidIntentUrl({ host: 'mapa.meshcorepolska.org', pathname: '/en/', search: `?node=${key}`, fallbackUrl: 'https://github.com/x/y/releases' }),
		`intent://mapa.meshcorepolska.org/en/?node=${key}#Intent;scheme=https;package=com.sefinek.meshcoremap;S.browser_fallback_url=https%3A%2F%2Fgithub.com%2Fx%2Fy%2Freleases;end`
	);
	assert.ok(!buildAndroidIntentUrl({ host: 'h', pathname: '/', search: '?a=1#frag' }).includes('frag'));
});
