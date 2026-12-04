// How a cluster of nodes looks on the website and in the app: a flat disc in one color that grows with the count.

// From the smallest. "min": the count a size starts at; "size": the diameter of the disc, in CSS pixels / dp.
export const CLUSTER_TIERS = [
	{ name: 'small', min: 0, size: 28, fontSize: 12 },
	{ name: 'medium', min: 10, size: 34, fontSize: 12 },
	{ name: 'large', min: 100, size: 42, fontSize: 13 },
	{ name: 'huge', min: 1000, size: 50, fontSize: 14 },
];

export const clusterTier = count => CLUSTER_TIERS.findLast(tier => count >= tier.min);

const tenths = (count, divisor) => Math.round(count / (divisor / 10)) / 10;

// A count short enough for a disc: 999, 1.2K, 41K, 1.5M. The app builds the same as a map expression (NodeLayer.js).
export const formatClusterCount = count => {
	if (count >= 1_000_000) return `${tenths(count, 1_000_000)}M`;
	if (count >= 10_000) return `${Math.round(count / 1000)}K`;

	return count >= 1000 ? `${tenths(count, 1000)}K` : String(count);
};
