import test from 'node:test';
import assert from 'node:assert/strict';
import { appIdentityHeaders, normalizeCertSha1 } from '../src/app-identity.js';

test('app identity headers carry the package and the signing certificate', () => {
	const sha1 = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD';
	assert.equal(normalizeCertSha1(sha1), 'aabbccddeeff00112233445566778899aabbccdd');
	assert.equal(normalizeCertSha1('aabbccddeeff00112233445566778899aabbccdd'), 'aabbccddeeff00112233445566778899aabbccdd');
	assert.equal(normalizeCertSha1('AA:BB'), null);
	assert.equal(normalizeCertSha1(''), null);

	const ids = { androidPackage: 'com.example.app', androidCertSha1: sha1, iosBundleId: 'com.example.ios' };
	assert.deepEqual(appIdentityHeaders({ platform: 'android', ...ids }), { 'X-Android-Package': 'com.example.app', 'X-Android-Cert': 'aabbccddeeff00112233445566778899aabbccdd' });
	assert.deepEqual(appIdentityHeaders({ platform: 'android', ...ids, androidCertSha1: null }), {});
	assert.deepEqual(appIdentityHeaders({ platform: 'ios', ...ids }), { 'X-Ios-Bundle-Identifier': 'com.example.ios' });
	assert.deepEqual(appIdentityHeaders({ platform: 'web', ...ids }), {});
});
