import { Marker, NavigationControl, Popup } from 'maplibre-gl';
import { t } from './i18n.js';
import { PALETTE } from '/core/colors.js';
import { haversineDistance, interpolate } from '/core/geo.js';
import { escapeHtml } from '/core/node-utils.js';
import { resolveBasemap, withBasemapFailure } from '/core/basemaps.js';
import { catalog, loadBasemap, showBasemap } from './basemaps.js';
import { createMap } from './create-map.js';
import { createBasemapCredits, createControl } from './map-controls.js';
import { createLabel } from './map-marks.js';
import { fitPoints, moveTo } from './map-view.js';
import { createOverlays, geojsonSource, lineFeature, OVERLAY_ORDER } from './overlays.js';

const TYPE_ICONS = { repeater: 'repeater', roomServer: 'room-server' };
const LABELED_LIMIT = 8;
const COVER_ZOOM = 11;
const lang = window.MAP_CONFIG.languageCode;
const cover = window.MAP_CONFIG.cover;

const points = JSON.parse(document.getElementById('embed-points').textContent);

const distanceKm = (a, b) => haversineDistance({ lat: a.a, lng: a.o }, { lat: b.a, lng: b.o }) / 1000;

const decimal = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
const formatDistance = km => {
	if (km < 1) return `${whole.format(Math.max(1, Math.round(km * 10) * 100))} m`;
	return `${(km < 10 ? decimal : whole).format(km)} km`;
};

// Minimum spanning tree (Prim): n - 1 shortest links, no clutter on the map
const spanningLinks = nodes => {
	if (nodes.length < 2) return [];

	const linked = new Set([0]);
	const links = [];
	while (linked.size < nodes.length) {
		let best = null;
		for (const from of linked) {
			for (let to = 0; to < nodes.length; to++) {
				if (linked.has(to)) continue;
				const km = distanceKm(nodes[from], nodes[to]);
				if (!best || km < best.km) best = { from, to, km };
			}
		}
		linked.add(best.to);
		links.push(best);
	}
	return links;
};

const maxSpanKm = nodes => {
	let max = 0;
	for (let i = 0; i < nodes.length; i++) {
		for (let j = i + 1; j < nodes.length; j++) max = Math.max(max, distanceKm(nodes[i], nodes[j]));
	}
	return max;
};

const toLatLng = point => ({ lat: point.a, lng: point.o });

// A finger dragged over the embedded map scrolls the page around it.
const map = createMap({
	view: { lat: points[0].a, lon: points[0].o, zoom: 12 },
	scrollZoom: false,
	...(window.matchMedia('(pointer: coarse)').matches && { dragPan: false }),
	...(cover && { interactive: false }),
});
const overlays = createOverlays(map);

// Wheel zoom turns on after a click on the map, so it does not block scrolling of the profile page
if (!cover) {
	map.getContainer().addEventListener('pointerdown', () => map.scrollZoom.enable());
	window.addEventListener('blur', () => map.scrollZoom.disable());
	map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
}

// The bottom part of the cover is darkened by the page gradient, so the credits and the logo go to the top
const showCredits = createBasemapCredits(map, cover ? { creditsPosition: 'top-left', logoPosition: 'top-left' } : { creditsPosition: 'bottom-right', logoPosition: 'bottom-left' });

let failures = {};
const useBaseMap = async () => {
	const { active: name } = resolveBasemap({ catalog, selected: null, failures });
	try {
		const basemap = await loadBasemap(name);
		showCredits(name, basemap.attribution);
		await showBasemap(map, name, basemap);
	} catch (err) {
		console.error(`Base map "${name}" failed:`, err);
		const next = withBasemapFailure(failures, name, err?.status);
		if (next === failures) return;

		failures = next;
		await useBaseMap();
	}
};
void useBaseMap();

const createPin = (point, extraHtml = '') => {
	const element = document.createElement('div');
	element.className = `svg-node-icon embed-pin embed-pin--${point.t}`;
	element.innerHTML = `${extraHtml}<svg width="34" height="34"><use href="/icons/node-types.svg#${TYPE_ICONS[point.t]}"></use></svg>`;

	return new Marker({ element }).setLngLat([point.o, point.a]);
};

const typeLabel = kind => t(`node:types.${kind}`);

const formatCoord = value => value.toFixed(5);

const popupHtml = point => `
	<div class="embed-popup">
		<div class="embed-popup__head">
			<svg width="32" height="32" class="embed-pin--${point.t}"><use href="/icons/node-types.svg#${TYPE_ICONS[point.t]}"></use></svg>
			<div class="embed-popup__title">
				<strong>${escapeHtml(point.n)}</strong>
				<span class="embed-badge embed-badge--${point.t}">${escapeHtml(typeLabel(point.t))}</span>
			</div>
		</div>
		<div class="embed-popup__coords">${formatCoord(point.a)}, ${formatCoord(point.o)}</div>
		<a class="embed-popup__link" href="${window.MAP_CONFIG.homeUrl}?node=${point.k}" target="_blank" rel="noopener">${escapeHtml(t('embed:openNode'))}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg></a>
	</div>`;

const labeled = points.length <= LABELED_LIMIT;
for (const point of points) {
	if (cover) {
		createPin(point, '<span class="embed-pulse"></span>').addTo(map);
		continue;
	}

	const pin = createPin(point, `<span class="embed-tip" aria-hidden="true">${escapeHtml(point.n)}</span>`);
	const element = pin.getElement();
	element.classList.toggle('embed-pin--labeled', labeled);
	element.setAttribute('role', 'button');
	element.setAttribute('aria-label', point.n);
	pin
		.setPopup(new Popup({ closeButton: false, className: 'embed-popup-wrap', offset: 20, maxWidth: '304px' }).setHTML(popupHtml(point)))
		.addTo(map);
}

const links = cover ? [] : spanningLinks(points).map(({ from, to, km }) => ({ from: toLatLng(points[from]), to: toLatLng(points[to]), km }));
if (links.length) {
	overlays.set('embed-links', {
		order: OVERLAY_ORDER.path,
		source: geojsonSource(links.map(({ from, to }) => lineFeature([from, to]))),
		layers: [{ type: 'line', paint: { 'line-color': PALETTE.blue, 'line-width': 2, 'line-opacity': 0.85, 'line-dasharray': [3, 3] } }],
	});
}
for (const { from, to, km } of links) createLabel(interpolate(from, to, 0.5), 'embed-distance', formatDistance(km)).addTo(map);

const count = kind => points.filter(p => p.t === kind).length;
const summaryHtml = () => {
	const parts = ['repeater', 'roomServer'].flatMap(kind => {
		const n = count(kind);
		return n ? [`<span class="embed-chip embed-chip--${kind}"><b>${n}</b> ${escapeHtml(t(`node:units.${kind}`, { count: n }))}</span>`] : [];
	});
	if (points.length > 1) parts.push(`<span class="embed-chip">${escapeHtml(t('embed:span'))} <b>${escapeHtml(formatDistance(maxSpanKm(points)))}</b></span>`);

	return parts.join('');
};
if (!cover) {
	const summary = document.createElement('div');
	summary.className = 'embed-summary';
	summary.innerHTML = summaryHtml();
	map.addControl(createControl(summary), 'top-left');
}

const fit = () => {
	if (cover) {
		moveTo(map, { ...toLatLng(points[0]), zoom: COVER_ZOOM }, { animate: false });
		const { clientWidth, clientHeight } = map.getContainer();
		// Keep the pin in the upper right, clear of the title and key field of the page header
		map.panBy([-clientWidth * 0.22, clientHeight * 0.12], { animate: false });
	} else if (points.length === 1) {
		moveTo(map, { ...toLatLng(points[0]), zoom: 13 }, { animate: false });
	} else {
		fitPoints(map, points.map(toLatLng), { padding: 56, maxZoom: 14, animate: false });
	}
};
fit();
map.on('resize', fit);
