import { Popup } from 'maplibre-gl';

// From the lowest, whatever the order they are drawn in. Markers are always above them all.
export const OVERLAY_ORDER = { clusterOutline: 0, spiderLegs: 1, coverage: 2, path: 3 };

const layerId = (id, i) => `${id}:${i}`;

// Shapes of our own over the basemap. The hovered one shows the "tooltip" property of its feature, a marker the data-tooltip of its element.
export const createOverlays = map => {
	const overlays = new Map();
	// A basemap replaces the whole style; between that and its style.load nothing can be added to the map.
	let ready = false;

	const erase = id => {
		const layers = overlays.get(id).layers.map((_, i) => layerId(id, i));
		for (const layer of layers) if (map.getLayer(layer)) map.removeLayer(layer);
		if (map.getSource(id)) map.removeSource(id);
	};

	const draw = id => {
		const { order, source, layers } = overlays.get(id);
		const above = [...overlays].filter(([, other]) => other.order > order).sort(([, a], [, b]) => a.order - b.order);
		const before = above.map(([otherId]) => layerId(otherId, 0)).find(otherLayer => map.getLayer(otherLayer));

		map.addSource(id, source);
		layers.forEach((layer, i) => map.addLayer({ id: layerId(id, i), source: id, ...layer }, before));
	};

	map.on('styledataloading', () => { ready = false; });
	map.on('style.load', () => {
		ready = true;
		for (const id of overlays.keys()) {
			// The style rebuilt after a lost WebGL context already has them.
			erase(id);
			draw(id);
		}
	});

	const tooltip = new Popup({ closeButton: false, closeOnClick: false, focusAfterOpen: false, className: 'map-tooltip', maxWidth: 'none', offset: 12 });
	let tooltipText = null;

	const hideTooltip = () => {
		tooltipText = null;
		tooltip.remove();
	};

	const tooltipAt = ({ point, originalEvent: { target } }) => {
		if (target !== map.getCanvas()) return target.closest('[data-tooltip]')?.dataset.tooltip;
		if (!ready) return undefined;

		const layers = [...overlays].flatMap(([id, overlay]) => overlay.tooltips ? overlay.layers.map((_, i) => layerId(id, i)) : []);
		return layers.length ? map.queryRenderedFeatures(point, { layers })[0]?.properties.tooltip : undefined;
	};

	map.on('mousemove', event => {
		const text = tooltipAt(event);
		if (!text) {
			hideTooltip();
			return;
		}

		if (text !== tooltipText) tooltip.setText(text);
		tooltipText = text;
		tooltip.setLngLat(event.lngLat);
		if (!tooltip.isOpen()) tooltip.addTo(map);
	});
	map.on('mouseout', hideTooltip);

	return {
		// overlay: { order, source, layers, tooltips }; layers without an id and a source.
		set(id, overlay) {
			if (ready && overlays.has(id)) erase(id);
			overlays.set(id, overlay);
			if (ready) draw(id);
		},
		remove(id) {
			if (ready && overlays.has(id)) erase(id);
			overlays.delete(id);
		},
	};
};

const toPosition = ({ lat, lng }) => [lng, lat];

const feature = (type, coordinates, properties) => ({ type: 'Feature', geometry: { type, coordinates }, properties });

// points: [{ lat, lng }]
export const lineFeature = (points, properties = {}) => feature('LineString', points.map(toPosition), properties);
export const polygonFeature = (points, properties = {}) => feature('Polygon', [[...points, points[0]].map(toPosition)], properties);
export const pointFeature = (point, properties = {}) => feature('Point', toPosition(point), properties);

export const geojsonSource = features => ({ type: 'geojson', data: { type: 'FeatureCollection', features } });
