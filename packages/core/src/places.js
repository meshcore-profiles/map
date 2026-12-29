// Search for towns, streets, peaks and other places in OpenStreetMap data, with Photon (https://photon.komoot.io). It is a demo server for very occasional
// searches, so callers wait until the user stops typing.
import { parseCoordinates } from './geo.js';

export const PLACE_SEARCH_ORIGIN = 'https://photon.komoot.io';
export const PLACE_SEARCH_DELAY_MS = 600;

const MIN_QUERY_LENGTH = 3;
const MAX_QUERY_LENGTH = 100;
const MAX_PLACES = 6;
const CACHE_SIZE = 50;
// The languages Photon has besides the local names, which it uses for any other one.
const LANGUAGES = ['en', 'de', 'fr'];
// Closer in, a place nearby wins over the exact name of one far away.
const MAX_BIAS_ZOOM = 12;
// Short ones need a digit, because "Bad" may be the beginning of a town.
const KEY_PREFIX_PATTERN = /^(?:[0-9a-f]{8,}|(?=.*\d)[0-9a-f]+)$/i;
// Numbers with nothing but signs and the letters of directions around them. "News" has no number, so it may be a place.
const COORDINATE_PART_PATTERN = /^(?=\D*\d)[\d\s.,;°'"′″’”“+\-NSEW]+$/i;
const LINK_PATTERN = /:\/\//;
// By Photon's type, for places without an extent.
const TYPE_ZOOMS = { country: 5, state: 7, county: 9, city: 12, district: 13, locality: 14, street: 16, house: 18 };
const DEFAULT_ZOOM = 14;

// Coordinates (also half-typed), links and keys of nodes are no places, so they are not sent anywhere.
export const isPlaceQuery = text => {
	const query = text.trim();

	return query.length >= MIN_QUERY_LENGTH && query.length <= MAX_QUERY_LENGTH
		&& ![KEY_PREFIX_PATTERN, COORDINATE_PART_PATTERN, LINK_PATTERN].some(pattern => pattern.test(query))
		&& !parseCoordinates(query);
};

const toPlace = ({ properties, geometry }) => {
	const { name, street, housenumber, city, county, state, country, extent, type, osm_key: key } = properties;
	const title = name ?? [street, housenumber].filter(Boolean).join(' ');
	const [lng, lat] = geometry.coordinates;
	const area = [...new Set([city, county, state, country])].filter(part => part && part !== title).join(', ');
	const [west, north, east, south] = extent ?? [];

	return {
		name: title,
		area,
		lat,
		lng,
		// Peaks and lakes are shown from their point.
		bounds: extent && key !== 'natural' ? [west, south, east, north] : null,
		zoom: TYPE_ZOOMS[type] ?? DEFAULT_ZOOM,
	};
};

// Returns search(query, { near, signal }) => [{ name, area, lat, lng, bounds: [west, south, east, north] | null, zoom }]. near: { lat, lng, zoom } of the map,
// whose surroundings come first.
export const createPlaceSearch = ({ language, fetchImpl = (...args) => fetch(...args) }) => {
	const cache = new Map();

	return async (query, { near, signal } = {}) => {
		const params = new URLSearchParams({ q: query.trim(), limit: MAX_PLACES });
		if (LANGUAGES.includes(language)) params.set('lang', language);
		if (near) {
			params.set('lat', near.lat.toFixed(1));
			params.set('lon', near.lng.toFixed(1));
			params.set('zoom', Math.min(MAX_BIAS_ZOOM, Math.round(near.zoom)));
		}

		const url = `${PLACE_SEARCH_ORIGIN}/api/?${params}`;
		if (cache.has(url)) return cache.get(url);

		const res = await fetchImpl(url, { signal });
		if (!res.ok) throw new Error(`Place search failed with HTTP ${res.status}.`);

		const { features } = await res.json();
		// A town comes twice, as a place and as an administrative area, and a street once for each of its parts.
		const places = new Map();
		for (const place of features.map(toPlace)) {
			const id = `${place.name}|${place.area}`;
			if (place.name && !places.has(id)) places.set(id, place);
		}

		const found = [...places.values()];
		if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
		cache.set(url, found);

		return found;
	};
};
