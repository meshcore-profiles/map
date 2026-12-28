import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Import this first: the website's modules imported after it (with import()) run in Node.js, without a document or WebGL.

const root = path.join(import.meta.dirname, '../../..');
const fileUrl = file => pathToFileURL(path.join(root, file)).href;

const createEvents = () => {
	const handlers = {};

	return {
		listen: (type, handler) => (handlers[type] ??= []).push(handler),
		emit: (type, event) => handlers[type]?.forEach(handler => handler(event)),
	};
};

export const createElement = () => {
	const events = createEvents();
	const classes = new Set();
	const attributes = {};

	const children = {};

	return {
		style: { setProperty(name, value) { this[name] = value; } },
		dataset: {},
		offsetWidth: 0,
		attributes,
		classes,
		classList: {
			add: name => classes.add(name),
			remove: name => classes.delete(name),
			contains: name => classes.has(name),
			toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
		},
		// One element per selector, whatever the HTML holds.
		querySelector: selector => children[selector] ??= createElement(),
		setAttribute(name, value) { attributes[name] = value; },
		append: () => undefined,
		contains: () => false,
		addEventListener: events.listen,
		dispatch: events.emit,
	};
};

export const createEventTarget = extra => {
	const events = createEvents();
	const once = (type, handler) => {
		let done = false;
		events.listen(type, event => {
			if (done) return;

			done = true;
			handler(event);
		});
	};

	return { on: events.listen, once, fire: events.emit, ...extra };
};

export const shownMarkers = new Set();

class Marker {
	opacity = '1';

	constructor({ element }) {
		this.element = element;
	}

	getElement() {
		return this.element;
	}

	getLngLat() {
		return this.lngLat;
	}

	setLngLat(position) {
		this.lngLat = Array.isArray(position) ? { lng: position[0], lat: position[1] } : position;
		return this;
	}

	setOpacity(opacity) {
		this.opacity = opacity;
		return this;
	}

	addTo() {
		shownMarkers.add(this);
		return this;
	}

	remove() {
		shownMarkers.delete(this);
		return this;
	}
}

class LngLatBounds {
	points = [];

	extend(point) {
		this.points.push(point);
		return this;
	}

	getCenter() {
		return this.points[0];
	}
}

class Popup {
	open = false;

	setText(text) {
		this.text = text;
		return this;
	}

	setLngLat(position) {
		this.lngLat = position;
		return this;
	}

	isOpen() {
		return this.open;
	}

	addTo() {
		this.open = true;
		Popup.last = this;
		return this;
	}

	remove() {
		this.open = false;
		return this;
	}
}

export const maplibre = { Marker, LngLatBounds, Popup };
globalThis.maplibreStub = maplibre;
globalThis.document = { createElement, documentElement: createElement() };
globalThis.matchMedia = () => ({ ...createElement(), matches: false });

const MAPLIBRE_URL = `data:text/javascript,${encodeURIComponent(`export const { ${Object.keys(maplibre).join(', ')} } = globalThis.maplibreStub;`)}`;

// What the import map and the server resolve in the browser.
registerHooks({
	resolve(specifier, context, next) {
		if (specifier === 'maplibre-gl') return { url: MAPLIBRE_URL, shortCircuit: true };
		if (specifier === 'kdbush') return next(fileUrl('apps/web/public/vendor/supercluster/kdbush.mjs'), context);
		if (specifier.startsWith('/core/')) return next(fileUrl(`packages/core/src/${specifier.slice(6)}`), context);
		return next(specifier, context);
	},
});
