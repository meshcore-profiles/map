import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { pack, unpack } from 'msgpackr';

// Node sets as they are sent to clients, prepared once per refresh of the cached data. They are compressed here, because proxies do not compress
// application/octet-stream on their own. The slim set leaves out the contact links (almost half of the size, needed for one node at a time).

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

const slimDown = (source, withLinks) => {
	const nodes = unpack(source);
	const links = withLinks ? new Map() : null;
	for (const node of nodes) {
		// Copied, so the map does not keep the whole source buffer alive.
		if (links && node.l) links.set(Buffer.from(node.pk).toString('hex'), Buffer.from(node.l));
		delete node.l;
	}

	return { data: pack(nodes), links };
};

// readSource(region) resolves to the cached MessagePack buffer, or null without cached data.
export const createNodeBundles = readSource => {
	const entries = new Map();

	const build = async (region, slim) => {
		const source = await readSource(region);
		if (!source) return null;

		// Links are looked up in the whole set only, which also covers the nodes of every region.
		const { data, links } = slim ? slimDown(source, region === 'all') : { data: source, links: null };

		return { data, links, encoded: await compress(data) };
	};

	// tag: the time of the last refresh of the cached data, null when unknown (then nothing is reused).
	// Requests arriving while a bundle is being built wait for that one. Resolves to null without cached data.
	return (region, tag, { slim }) => {
		const key = `${region}:${slim ? 'slim' : 'full'}`;
		const current = entries.get(key);
		if (current && tag !== null && current.tag === tag) return current.bundle;

		const entry = { tag, bundle: build(region, slim) };
		entries.set(key, entry);

		// A failed or empty build is not remembered.
		const forget = () => {
			if (entries.get(key) === entry) entries.delete(key);
		};
		entry.bundle.then(bundle => bundle || forget(), forget);

		return entry.bundle;
	};
};
