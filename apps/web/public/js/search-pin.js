import { Marker } from 'maplibre-gl';
import { createMarkerButton } from './node-markers.js';

export const createSearchPin = map => {
	let point = null;
	let onOpen = null;
	const element = createMarkerButton({
		className: 'search-pin',
		html: '<svg aria-hidden="true"><use href="/icons/icons.svg#map-pin"></use></svg><span class="map-label"></span>',
		onActivate: () => {
			const { left, width, bottom } = element.getBoundingClientRect();
			onOpen(point, { x: left + width / 2, y: bottom });
		},
	});
	const label = element.querySelector('span');
	const marker = new Marker({ element, anchor: 'bottom' });

	return {
		// openHandler(point, { x, y }): the point of /core/points.js the pin marks, and where on the screen the pin stands.
		show({ name, lat, lng }, openHandler) {
			point = { lat, lng, label: name };
			onOpen = openHandler;
			label.textContent = name;
			marker.setLngLat([lng, lat]).addTo(map);
		},
		remove() {
			point = null;
			marker.remove();
		},
		isPin: other => point !== null && other === point,
		pointAt: target => point && element.contains(target) ? point : null,
	};
};
