import { memo } from 'react';
import { Images } from '@maplibre/maplibre-react-native';
import { useGlyphBatches } from './clientGlyphs';
import { NODE_IMAGES } from './nodeImages';

export const MarkerImages = memo(() => {
	const glyphBatches = useGlyphBatches();

	return (
		<>
			<Images images={NODE_IMAGES} />
			{glyphBatches.map(batch => <Images key={batch.id} images={batch.images} />)}
		</>
	);
});
