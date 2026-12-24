import { createMastSprites, LATTICE, POLE_WIDTH } from './mast-sprites.js';
import { getSize } from './map-view.js';
import { isOnLattice, MAST_HEIGHTS } from './node-markers.js';

// How far a mast, its shadow and its name reach from its foot.
const REACH_PX = 130;

// The browser cannot move hundreds of elements in every frame, so while the map moves the same masts are painted here. The numbers are those of css/map/masts.css.
export const createMastCanvas = map => {
	const container = map.getContainer();
	const canvas = document.createElement('canvas');
	canvas.className = 'mast-canvas';
	canvas.hidden = true;
	map.getCanvasContainer().append(canvas);

	let context = null;
	let sprites = null;
	let loading = false;
	let ratio = 1;

	const fit = ({ width, height }) => {
		const [columns, rows] = [Math.round(width * ratio), Math.round(height * ratio)];
		if (canvas.width !== columns || canvas.height !== rows) {
			canvas.width = columns;
			canvas.height = rows;
			canvas.style.width = `${width}px`;
			canvas.style.height = `${height}px`;
		}
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		context.clearRect(0, 0, width, height);
	};

	const paint = ({ image, width, height }, x, y, scale = 1) => context.drawImage(image, x, y, width * scale, height * scale);

	const drawMast = ({ type }, { x, y, scale, rise }, frame) => {
		const onLattice = isOnLattice(type);
		const shadow = sprites.shadow(onLattice);
		paint(shadow, x - shadow.x * scale, y - shadow.y * scale, scale);

		const length = MAST_HEIGHTS[type] * scale;
		if (!onLattice) {
			context.drawImage(sprites.pole(MAST_HEIGHTS[type]).image, x - POLE_WIDTH / 2 * scale, y - length * rise, POLE_WIDTH * scale, length * rise);
			return;
		}

		const { image, frameWidth } = sprites.lattice(length);
		const width = length * LATTICE.width;
		context.drawImage(image, frame * frameWidth, 0, frameWidth, image.height, x - width / 2, y - length * rise, width, length * LATTICE.height * rise);
	};

	const drawNode = (item, frame, named) => {
		const { key, marker, x, iconCenter, iconScale, nameBottom } = item;
		const element = marker.getElement();
		drawMast(key, item, frame);

		const icon = sprites.icon(key, element);
		paint(icon, x - icon.width / 2 * iconScale, iconCenter - icon.height / 2 * iconScale, iconScale);

		if (!named || element.querySelector('.node-name').classList.contains('node-name-hidden')) return;
		const name = sprites.name(marker, key);
		paint(name, x - name.width / 2, nameBottom - name.height);
	};

	const drawCluster = ({ marker, x, y }) => {
		const disc = sprites.cluster(marker);
		context.globalAlpha = Number(marker.getElement().style.opacity || 1);
		paint(disc, x - disc.width / 2, y - disc.height / 2);
		context.globalAlpha = 1;
	};

	return {
		async load() {
			if (sprites || loading) return;

			loading = true;
			try {
				sprites = await createMastSprites(container);
				context = canvas.getContext('2d');
			} catch (err) {
				console.error('Failed to load the mast pictures, so the markers move by themselves:', err);
			} finally {
				loading = false;
			}
		},
		isReady: () => context !== null,
		show() {
			ratio = window.devicePixelRatio;
			sprites.update(ratio);
			canvas.hidden = false;
		},
		hide() {
			canvas.hidden = true;
		},
		// items: from the back to the front.
		draw(items, frame) {
			const size = getSize(map);
			const named = container.classList.contains('node-names');
			fit(size);

			for (const item of items) {
				if (item.x < -REACH_PX || item.x > size.width + REACH_PX || item.y < -REACH_PX || item.y > size.height + 2 * REACH_PX) continue;

				if (typeof item.key === 'object') drawNode(item, frame, named);
				else drawCluster(item);
			}
		},
	};
};
