import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSettings, resetSettings, sanitizeSettings } from '../src/storage/settingsSchema.js';

test('a first launch has the defaults of the device region', () => {
	assert.deepEqual(sanitizeSettings(null, 'pl-PL'), createDefaultSettings('pl-PL'));
	assert.equal(sanitizeSettings(null, 'pl-PL').region, 'pl');
	assert.equal(sanitizeSettings(null, 'en-US').region, 'all');
});

test('error reporting needs an answer of the user', () => {
	const consent = saved => sanitizeSettings(saved, 'en-US').errorReportingConsent;

	assert.equal(consent(null), null);
	assert.equal(consent({ errorReporting: true }), null);
	assert.equal(consent({ errorReporting: false }), false);
	assert.equal(consent({ errorReportingConsent: true }), true);
	assert.equal(consent({ errorReportingConsent: false, errorReporting: true }), false);
});

test('unusable saved values give way to the defaults', () => {
	const settings = sanitizeSettings({ region: 'x', language: 'de', coverageStyle: 1, filters: { clusteringZoom: 99 } }, 'en-US');

	assert.equal(settings.region, 'all');
	assert.equal(settings.language, 'auto');
	assert.equal(settings.coverageStyle, 'tiles');
	assert.equal(settings.filters.clusteringZoom, 17);
});

test('onboarding runs on first launch and while setup is unfinished', () => {
	assert.equal(sanitizeSettings(null, 'pl-PL').onboardingDone, false);
	assert.equal(sanitizeSettings({ region: 'pl' }, 'pl-PL').onboardingDone, true);
	assert.equal(sanitizeSettings({ onboardingDone: false }, 'pl-PL').onboardingDone, false);
});

test('developer mode is off until it was unlocked', () => {
	assert.equal(sanitizeSettings(null, 'en-US').developer, false);
	assert.equal(sanitizeSettings({ developer: 'yes' }, 'en-US').developer, false);
	assert.equal(sanitizeSettings({ developer: true }, 'en-US').developer, true);
});

test('a reset keeps the finished setup, the consent and the own API keys', () => {
	const saved = sanitizeSettings({ onboardingDone: true, errorReportingConsent: false, region: 'pl', haptics: false }, 'en-US');
	const reset = resetSettings({ ...saved, apiKeys: { esri: 'key' } }, 'en-US');

	assert.deepEqual(reset, { ...createDefaultSettings('en-US'), onboardingDone: true, errorReportingConsent: false, apiKeys: { esri: 'key' } });
});
