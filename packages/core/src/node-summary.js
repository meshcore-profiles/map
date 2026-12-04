// What a node set holds, for showing it in a few numbers.
import { haversineDistance } from './geo.js';
import { NODE_TYPES } from './nodes.js';

export const NEARBY_RADIUS_KM = 25;
const REPEATER = 2;

// byType: the nodes grouped by type. location: { lat, lon } of the user, or null. Returns { counts, total, nearby, nearest }: counts by type, and about
// the repeaters around the user: how many are within NEARBY_RADIUS_KM and the closest one as { node, distance } (meters). Without a location, or
// without repeaters, nearest is null.
export const summarizeNodes = (byType, location = null) => {
	const counts = Object.fromEntries(NODE_TYPES.map(type => [type, byType[type]?.length ?? 0]));
	const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
	let nearby = 0;
	let nearest = null;

	if (location) {
		const here = { lat: location.lat, lng: location.lon };
		for (const node of byType[REPEATER] ?? []) {
			const distance = haversineDistance(here, { lat: node.lat, lng: node.lon });
			if (distance <= NEARBY_RADIUS_KM * 1000) nearby++;
			if (!nearest || distance < nearest.distance) nearest = { node, distance };
		}
	}

	return { counts, total, nearby, nearest };
};
