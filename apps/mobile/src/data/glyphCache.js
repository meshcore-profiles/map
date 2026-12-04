import { Directory, File, Paths } from 'expo-file-system';

// The rasterized client markers, kept between launches so they are drawn only once: a file per batch, each { name: data URI }. They can be drawn again,
// hence the cache directory. Raise the version when the drawing changes (components/clientGlyphs.js).
const dir = new Directory(Paths.cache, 'glyphs-v1');

const readBatch = async file => {
	try {
		return JSON.parse(await file.text());
	} catch (err) {
		console.warn('Dropping an unreadable marker batch:', err.message);
		file.delete();
		return null;
	}
};

export const readGlyphBatches = async () => {
	if (!dir.exists) return [];

	const batches = await Promise.all(dir.list().filter(entry => entry instanceof File).map(readBatch));

	return batches.filter(Boolean);
};

let writes = 0;

export const writeGlyphBatch = async images => {
	dir.create({ intermediates: true, idempotent: true });
	const file = new File(dir, `${Date.now()}-${++writes}.json`);
	file.create({ overwrite: true });
	await file.write(JSON.stringify(images));
};
