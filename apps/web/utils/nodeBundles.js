import { promisify } from 'node:util';
import zlib from 'node:zlib';

// Node sets as they are sent to clients, compressed once per refresh of the cached data. They are compressed here, because proxies do not compress
// application/octet-stream on their own.

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);
const BROTLI_QUALITY = 4;

const compress = async data => {
	const [br, gz] = await Promise.all([
		brotli(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } }),
		gzip(data),
	]);

	return { br, gzip: gz };
};

// readSource(region) resolves to the cached MessagePack buffer, or null without cached data.
export const createNodeBundles = readSource => {
	const entries = new Map();

	const build = async region => {
		const source = await readSource(region);
		if (!source) return null;

		return { data: source, encoded: await compress(source) };
	};

	// tag: the time of the last refresh of the cached data, null when unknown (then nothing is reused).
	// Requests arriving while a bundle is being built wait for that one. Resolves to null without cached data.
	return (region, tag) => {
		const current = entries.get(region);
		if (current && tag !== null && current.tag === tag) return current.bundle;

		const entry = { tag, bundle: build(region) };
		entries.set(region, entry);

		// A failed or empty build is not remembered.
		const forget = () => {
			if (entries.get(region) === entry) entries.delete(region);
		};
		entry.bundle.then(bundle => bundle || forget(), forget);

		return entry.bundle;
	};
};
