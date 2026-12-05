import { Directory, File, Paths } from 'expo-file-system';
import { mergeGlyphBatches } from '@meshcore-map/core/glyph-batches';

// The rasterized client markers, kept between launches so they are drawn only once: a file per batch, each { name: data URI }. They can be drawn again,
// hence the cache directory. Raise the version when the drawing changes (components/clientGlyphs.js).
const dir = new Directory(Paths.cache, 'glyphs-v1');

const readBatch = async file => {
	try {
		return { file, images: JSON.parse(await file.text()) };
	} catch (err) {
		console.warn('Dropping an unreadable marker batch:', err.message);
		file.delete();
		return null;
	}
};

let writes = 0;

export const writeGlyphBatch = async images => {
	dir.create({ intermediates: true, idempotent: true });
	const file = new File(dir, `${Date.now()}-${++writes}.json`);
	file.create({ overwrite: true });
	await file.write(JSON.stringify(images));
};

// The old files go only once the merged ones are written, so a process killed halfway leaves markers twice rather than none.
const replaceBatches = async (files, merged) => {
	try {
		for (const images of merged) await writeGlyphBatch(images);
		files.forEach(file => file.delete());
	} catch (err) {
		console.warn('Saved markers not merged:', err.message);
	}
};

export const readGlyphBatches = async () => {
	if (!dir.exists) return [];

	const saved = (await Promise.all(dir.list().filter(entry => entry instanceof File).map(readBatch))).filter(Boolean);
	const batches = saved.map(({ images }) => images);
	const merged = mergeGlyphBatches(batches);
	if (!merged) return batches;

	await replaceBatches(saved.map(({ file }) => file), merged);

	return merged;
};
