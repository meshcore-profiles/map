import { memo, useMemo } from 'react';
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { destinationPoint } from '@meshcore-map/core/geo';
import { isPrecise } from '@meshcore-map/core/location-search';
import { colors } from '../theme';

const COLOR = { gps: colors.blue, manual: colors.amber };
const CIRCLE_STEPS = 64;

const haloPaint = color => ({ 'circle-color': color, 'circle-opacity': 0.22, 'circle-radius': 18 });
const dotPaint = color => ({ 'circle-color': color, 'circle-radius': 7, 'circle-stroke-width': 3, 'circle-stroke-color': colors.onAccent });

// The area a rough position may be anywhere in.
const accuracyArea = ({ lat, lon, accuracy }) => {
	const ring = Array.from({ length: CIRCLE_STEPS + 1 }, (_, step) => {
		const point = destinationPoint({ lat, lng: lon }, 360 / CIRCLE_STEPS * (step % CIRCLE_STEPS), accuracy);

		return [point.lng, point.lat];
	});

	return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { kind: 'area' } };
};

// The place of the user: blue where the device says it is, amber where the user put the marker. A rough position comes with the area it may be in.
export const LocationMarker = memo(({ scope, position }) => {
	const color = COLOR[position.source];
	const data = useMemo(() => {
		const dot = { type: 'Feature', geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: { kind: 'dot' } };
		const rough = position.accuracy && !isPrecise(position);

		return { type: 'FeatureCollection', features: rough ? [accuracyArea(position), dot] : [dot] };
	}, [position]);

	return (
		<GeoJSONSource id={`user-location-${scope}`} data={data}>
			<Layer id={`user-location-area-${scope}`} type="fill" filter={['==', ['get', 'kind'], 'area']} paint={{ 'fill-color': color, 'fill-opacity': 0.14, 'fill-outline-color': color }} />
			<Layer id={`user-location-halo-${scope}`} type="circle" filter={['==', ['get', 'kind'], 'dot']} paint={haloPaint(color)} />
			<Layer id={`user-location-dot-${scope}`} type="circle" filter={['==', ['get', 'kind'], 'dot']} paint={dotPaint(color)} />
		</GeoJSONSource>
	);
});
