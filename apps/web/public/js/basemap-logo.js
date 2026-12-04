/* global L */
import { catalog } from './basemaps.js';

// The logo some providers require on their maps. The returned function shows the one of the named map, or none.
export const createBasemapLogo = (map, position = 'bottomleft') => {
	const control = L.control({ position });
	const link = L.DomUtil.create('a', 'basemap-logo');
	const image = L.DomUtil.create('img', '', link);
	link.target = '_blank';
	link.rel = 'noopener';
	control.onAdd = () => link;

	return name => {
		const logo = catalog.byName(name)?.logo;
		if (!logo) {
			control.remove();
			return;
		}

		link.href = logo.url;
		Object.assign(image, { src: logo.src, alt: logo.alt, width: logo.width, height: logo.height });
		control.addTo(map);
	};
};
