import { catalog } from './basemaps.js';

export const createControl = element => {
	element.classList.add('maplibregl-ctrl');

	return { onAdd: () => element, onRemove: () => element.remove() };
};

// The credits of the shown basemap and the logo of a provider that requires one. Returns show(name, attribution).
export const createBasemapCredits = (map, { creditsPosition, logoPosition }) => {
	const credits = document.createElement('div');
	credits.className = 'map-attribution';
	map.addControl(createControl(credits), creditsPosition);

	const link = document.createElement('a');
	const image = document.createElement('img');
	link.className = 'basemap-logo';
	link.target = '_blank';
	link.rel = 'noopener';
	link.append(image);
	const logoControl = createControl(link);

	return (name, attribution) => {
		credits.innerHTML = attribution;

		const { logo } = catalog.byName(name);
		if (map.hasControl(logoControl)) map.removeControl(logoControl);
		if (!logo) return;

		link.href = logo.url;
		Object.assign(image, { src: logo.src, alt: logo.alt, width: logo.width, height: logo.height });
		map.addControl(logoControl, logoPosition);
	};
};
