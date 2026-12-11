// Other sites whose signup form for the MeshCore Flasher closed alpha posts to /api/v1/tester-signup of the Polish map.
// Their hostnames must also be added to the MeshCore Testers Turnstile widget (TESTERS_TURNSTILE_*) in Cloudflare.
export const TESTER_SIGNUP_ORIGINS = [
	'https://meshcorepolska.org',
	'https://flasher.meshcorepolska.org',
	...(process.env.NODE_ENV === 'production' ? [] : ['http://127.0.0.1:4101', 'http://localhost:4101']),
];
