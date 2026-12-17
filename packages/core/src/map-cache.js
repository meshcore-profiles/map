// How much of each base map the app keeps on the device, from the tile addresses the native map stores its tiles under.
import { BASEMAP_DEFINITIONS, MAP_PROVIDERS } from './basemap-config.js';
import { formatDecimal } from './format.js';

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

// Raster maps are told apart by the part of their address before the coordinates.
const RASTER = BASEMAP_DEFINITIONS.filter(definition => definition.group === 'tiles').map(definition => {
	const prefix = definition.url({}).split('{z}')[0];

	return { name: definition.name, pattern: new RegExp(`^${escape(prefix).replace(String.raw`\{s\}`, '[a-z]')}`) };
});

// A vector map pulls tiles from addresses known only to its style, so whatever else comes from its provider counts as that map.
const VECTOR = BASEMAP_DEFINITIONS.filter(definition => definition.group === 'vector').map(definition => {
	const hosts = MAP_PROVIDERS[definition.provider].hosts.map(escape).join('|');

	return { name: definition.name, pattern: new RegExp(`^https://([^/]+\\.)?(${hosts})/`) };
});

const MATCHERS = [...RASTER, ...VECTOR];

// rows: [{ template, saved, bytes }], saved: the tiles belong to a downloaded area. Returns the totals and the same split per map name:
// { browsed, saved, byName: { [name]: { browsed, saved } } }.
export const summarizeCache = rows => {
	const summary = { browsed: 0, saved: 0, byName: {} };

	for (const { template, saved, bytes } of rows) {
		const kind = saved ? 'saved' : 'browsed';
		summary[kind] += bytes;

		const name = MATCHERS.find(matcher => matcher.pattern.test(template))?.name;
		if (!name) continue;

		summary.byName[name] ??= { browsed: 0, saved: 0 };
		summary.byName[name][kind] += bytes;
	}

	return summary;
};

// A size for showing: whole megabytes from ten up, one decimal below, and never zero for something that is stored.
export const toMegabytes = bytes => {
	const value = bytes / 1_000_000;
	if (value >= 10) return formatDecimal(value, 0);

	return formatDecimal(bytes > 0 ? Math.max(0.1, value) : 0, 1, 0);
};
