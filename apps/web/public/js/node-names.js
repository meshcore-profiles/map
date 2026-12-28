import { getZoom } from './map-view.js';
import { clusterTierOf, ICON_HALF_PX, squareAround } from './node-markers.js';

// Zoomed out further, a 2D map has too many nodes to name them.
const NAMES_ZOOM = 12;
// As in css/map/node-names.css.
const NAME_GAP_PX = 1;
const REPEATER = 2;

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// entries: () => [[node or cluster id, marker]] of everything drawn.
export const createNodeNames = ({ map, entries, masts, scales }) => {
	const container = map.getContainer();
	let widths = new WeakMap();
	let height = 20;
	let enabled = false;

	const layOutFlat = () => {
		const iconHalf = ICON_HALF_PX * scales.icon;
		const items = entries().map(([key, marker]) => {
			const { x, y } = map.project(marker.getLngLat());
			const named = typeof key === 'object';
			const half = named ? iconHalf : clusterTierOf(marker).size * scales.cluster / 2;

			return { marker, named, first: named && key.type === REPEATER, x, y, bodies: [squareAround(x, y, half)], nameBottom: y + iconHalf + NAME_GAP_PX + height };
		});

		return items.sort((a, b) => b.first - a.first || b.y - a.y);
	};

	const arrange = (items, taken) => {
		const labels = items.map(({ marker }) => marker.getElement().querySelector('.node-name'));
		// All the widths are read before anything is written, so the page is laid out once.
		items.forEach(({ marker }, i) => {
			if (labels[i] && !widths.has(marker)) widths.set(marker, labels[i].offsetWidth);
		});

		items.forEach(({ marker, named, x, nameBottom, bodies }, i) => {
			if (labels[i]) {
				const half = widths.get(marker) / 2;
				const box = { left: x - half, right: x + half, top: nameBottom - height, bottom: nameBottom };
				const fits = named && !taken.some(other => overlaps(box, other));
				if (fits) taken.push(box);
				labels[i].classList.toggle('node-name-hidden', !fits);
			}
			// A mast stands in front of the names that come after it.
			if (masts.isShown()) taken.push(...bodies);
		});
	};

	// To be called whenever markers were added or the map came to rest.
	const refresh = () => {
		const onMasts = masts.isShown();
		const shown = enabled && (onMasts || getZoom(map) >= NAMES_ZOOM);
		container.classList.toggle('node-names', shown);

		// The markers are hidden then, so their names have no width to measure. The end of the movement refreshes them.
		if (masts.isPainting()) return;

		if (onMasts) {
			const items = masts.layOut();
			if (shown) arrange(items, []);
		} else if (shown) {
			const items = layOutFlat();
			arrange(items, items.flatMap(({ bodies }) => bodies));
		}
	};

	// Heights of the terrain that come later move the masts and what hides behind a hill.
	map.on('idle', () => {
		if (masts.isShown()) refresh();
	});

	return {
		refresh,
		setHeight(value) {
			if (value === height) return;
			height = value;
			widths = new WeakMap();
		},
		setEnabled(value) {
			enabled = value;
			refresh();
		},
	};
};
