// The rasterized client markers of the app are saved a batch at a time, many of them with a single marker. Each batch is a file to read at launch and
// a set of images of its own on the map, so they are put together once too many have piled up.
export const GLYPH_BATCH_SIZE = 240;
// How many batches more than the fewest possible are left as they are, so a few new markers do not rewrite everything.
export const GLYPH_SPARE_BATCHES = 8;

// batches: [{ name: image }]. Returns the merged batches, or null when the given ones can stay.
export const mergeGlyphBatches = (batches, { size = GLYPH_BATCH_SIZE, spare = GLYPH_SPARE_BATCHES } = {}) => {
	const markers = Object.entries(Object.assign({}, ...batches));
	if (batches.length <= Math.ceil(markers.length / size) + spare) return null;

	return Array.from({ length: Math.ceil(markers.length / size) }, (_, index) => Object.fromEntries(markers.slice(index * size, (index + 1) * size)));
};
