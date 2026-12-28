import { NODE_TYPE_ICON_NAMES, STATUS_COLORS } from '/core/colors.js';
import { CLIENT_ICON, clientIconFontSize, getColorForName, getNameIconLabel } from '/core/node-utils.js';
import { clusterTierOf, ICON_HALF_PX, MAST_FRAMES, MAX_MAST_SCALE } from './node-markers.js';

const ICONS_URL = '/icons/node-types.svg';
const LATTICE_URL = '/icons/mast.svg';
// The size of a symbol in ICONS_URL.
const GLYPH_SIZE = 512;
const ICON_SIZE = ICON_HALF_PX * 2;

// Heights the lattice is drawn at in advance. A picture made less than half as big loses the thin bars.
const LATTICE_LEVELS = [140, 70, 35];
// One frame of LATTICE_URL, for a mast of 128: 14 of the 142 lie below its feet.
export const LATTICE = { width: 44 / 128, height: 142 / 128 };

export const POLE_WIDTH = 5;

// As in css/map/node-names.css.
const NAME = { maxWidth: 170, sidePadding: 8, radius: 6 };

// Everything css/map colors the masts with, so another theme draws them again.
const STYLE_VARIABLES = [
	'--bg-panel', '--border-strong', '--text', '--font-body', '--font-mono',
	'--icon-scale', '--cluster-scale', '--cluster-fill', '--cluster-border', '--cluster-stroke',
	'--node-name-size', '--node-name-height',
	'--status-recent', '--status-stale', '--status-old', '--status-extinct',
];

const loadImage = async src => {
	const image = new Image();
	image.src = src;
	await image.decode();

	return image;
};

const loadGlyphs = async () => {
	const response = await fetch(ICONS_URL);
	if (!response.ok) throw new Error(`${ICONS_URL}: HTTP ${response.status}`);

	const sprite = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
	return new Map(Object.entries(NODE_TYPE_ICON_NAMES).map(([type, name]) => [Number(type), [...sprite.getElementById(name).querySelectorAll('path')].map(path => {
		const fill = path.getAttribute('fill');
		return { shape: new Path2D(path.getAttribute('d')), rule: path.getAttribute('fill-rule') ?? 'nonzero', fill: fill.startsWith('var(') ? null : fill };
	})]));
};

const bake = (width, height, density, paint) => {
	const image = new OffscreenCanvas(Math.max(1, Math.ceil(width * density)), Math.max(1, Math.ceil(height * density)));
	const context = image.getContext('2d');
	context.scale(image.width / width, image.height / height);
	paint(context);

	return { image, width, height };
};

const fillCentered = (context, text, x, y) => {
	const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText(text);
	context.textAlign = 'center';
	context.fillText(text, x, y + (fontBoundingBoxAscent - fontBoundingBoxDescent) / 2);
};

const shorten = (context, text, maxWidth) => {
	if (context.measureText(text).width <= maxWidth) return text;

	const chars = [...text];
	while (chars.length && context.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();

	return `${chars.join('')}…`;
};

// stops: [[offset, opacity]] of the black, on an ellipse around a point.
const paintGlow = (context, { x, y, rx, ry }, stops) => {
	const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
	for (const [offset, opacity] of stops) gradient.addColorStop(offset, `rgba(0, 0, 0, ${opacity})`);
	context.save();
	context.translate(x, y);
	context.scale(rx, ry);
	context.fillStyle = gradient;
	context.beginPath();
	context.arc(0, 0, 1, 0, 2 * Math.PI);
	context.fill();
	context.restore();
};

// The shadows of css/map/masts.css at scale 1. x and y: where the foot of the mast is.
const POLE_SHADOW = { width: 18, height: 8, x: 9, y: 4 };
const LATTICE_SHADOW = { width: 90, height: 44, x: 19, y: 30 };

const paintPoleShadow = context => paintGlow(context, { ...POLE_SHADOW, rx: 9, ry: 3.6 }, [[0, 0.5], [0.6, 0.3], [1, 0]]);

const paintLatticeShadow = context => {
	context.translate(LATTICE_SHADOW.x, LATTICE_SHADOW.y);
	context.scale(1, 0.5);
	context.rotate(-37 * Math.PI / 180);
	context.save();
	context.beginPath();
	context.rect(0, -11, 66, 22);
	context.clip();
	paintGlow(context, { x: 0, y: 0, rx: 66, ry: 11 }, [[0, 0.3], [0.55, 0.14], [1, 0]]);
	context.restore();
	paintGlow(context, { x: 0, y: 0, rx: 18, ry: 18 }, [[0, 0.34], [0.6, 0.2], [1, 0]]);
};

// Pictures of what the markers show, drawn once and then only copied.
export const createMastSprites = async container => {
	const [glyphs, latticeImage] = await Promise.all([loadGlyphs(), loadImage(LATTICE_URL)]);
	let style = '';
	let colors = null;
	let density = 1;
	let iconDensity = 1;
	let shared = new Map();
	let labels = new WeakMap();

	const once = (key, create) => {
		if (!shared.has(key)) shared.set(key, create());
		return shared.get(key);
	};

	const paintIcon = node => {
		if (node.type === 1) {
			const label = getNameIconLabel(node.adv_name);
			const color = getColorForName(node.adv_name);

			return once(`client ${color} ${label}`, () => bake(ICON_SIZE, ICON_SIZE, iconDensity, context => {
				context.scale(ICON_SIZE / CLIENT_ICON.size, ICON_SIZE / CLIENT_ICON.size);
				const center = CLIENT_ICON.size / 2;
				context.fillStyle = color;
				context.beginPath();
				context.arc(center, center, center, 0, 2 * Math.PI);
				context.fill();
				context.fillStyle = '#fff';
				context.font = `bold ${clientIconFontSize(label)}px sans-serif`;
				fillCentered(context, label, center, center);
			}));
		}

		return once(`icon ${node.type} ${node.status}`, () => bake(ICON_SIZE, ICON_SIZE, iconDensity, context => {
			const color = colors[`--status-${node.status}`] || STATUS_COLORS.none;
			context.scale(ICON_SIZE / GLYPH_SIZE, ICON_SIZE / GLYPH_SIZE);
			for (const { shape, rule, fill } of glyphs.get(node.type)) {
				context.fillStyle = fill ?? color;
				context.fill(shape, rule);
			}
		}));
	};

	const paintName = name => {
		const font = `600 ${colors['--node-name-size']} ${colors['--font-body']}`;
		const height = parseFloat(colors['--node-name-height']);
		const ruler = once('ruler', () => new OffscreenCanvas(1, 1).getContext('2d'));
		ruler.font = font;
		const text = shorten(ruler, name, NAME.maxWidth - 2 * NAME.sidePadding);
		const width = ruler.measureText(text).width + 2 * NAME.sidePadding;

		return bake(width, height, density, context => {
			context.beginPath();
			context.roundRect(0.5, 0.5, width - 1, height - 1, NAME.radius - 0.5);
			context.fillStyle = colors['--bg-panel'];
			context.fill();
			context.strokeStyle = colors['--border-strong'];
			context.stroke();
			context.fillStyle = colors['--text'];
			context.font = font;
			fillCentered(context, text, width / 2, height / 2);
		});
	};

	const paintCluster = marker => {
		const tier = clusterTierOf(marker);
		const scale = Number(colors['--cluster-scale']);
		const size = tier.size * scale;
		const border = parseFloat(colors['--cluster-border']) * scale;

		return bake(size, size, density, context => {
			context.fillStyle = colors['--cluster-fill'];
			context.beginPath();
			context.arc(size / 2, size / 2, size / 2, 0, 2 * Math.PI);
			context.fill();
			if (border) {
				context.beginPath();
				context.arc(size / 2, size / 2, (size - border) / 2, 0, 2 * Math.PI);
				context.lineWidth = border;
				context.strokeStyle = colors['--cluster-stroke'];
				context.stroke();
			}
			context.fillStyle = '#fff';
			context.font = `800 ${tier.fontSize * scale}px ${colors['--font-mono']}`;
			fillCentered(context, marker.getElement().textContent, size / 2, size / 2);
		});
	};

	const ofMarker = (marker, paint) => {
		if (!labels.has(marker)) labels.set(marker, paint());
		return labels.get(marker);
	};

	return {
		// To be called before the map starts moving, with the pixels of the screen per CSS pixel.
		update(pixelRatio) {
			const computed = getComputedStyle(container);
			const current = Object.fromEntries(STYLE_VARIABLES.map(name => [name, computed.getPropertyValue(name).trim()]));
			const next = JSON.stringify([pixelRatio, current]);
			if (next === style) return;

			style = next;
			colors = current;
			density = pixelRatio;
			iconDensity = density * MAX_MAST_SCALE * Number(colors['--icon-scale']);
			shared = new Map();
			labels = new WeakMap();
		},
		icon: paintIcon,
		name: (marker, node) => ofMarker(marker, () => paintName(node.adv_name)),
		cluster: marker => ofMarker(marker, () => paintCluster(marker)),
		shadow: onLattice => once(`shadow ${onLattice}`, () => (onLattice
			? { ...LATTICE_SHADOW, ...bake(LATTICE_SHADOW.width, LATTICE_SHADOW.height, density, paintLatticeShadow) }
			: { ...POLE_SHADOW, ...bake(POLE_SHADOW.width, POLE_SHADOW.height, density, paintPoleShadow) })),
		pole: height => once(`pole ${height}`, () => bake(POLE_WIDTH, height, density, context => {
			const gradient = context.createLinearGradient(0, 0, POLE_WIDTH, 0);
			gradient.addColorStop(0, '#f3f5f9');
			gradient.addColorStop(0.6, '#8e98ab');
			gradient.addColorStop(1, '#4b5467');
			context.fillStyle = gradient;
			context.beginPath();
			context.roundRect(0, 0, POLE_WIDTH, height, 2);
			context.fill();
		})),
		// All the frames side by side, in a size close to the height the mast is shown at.
		lattice(height) {
			const level = LATTICE_LEVELS.findLast(candidate => candidate >= height) ?? LATTICE_LEVELS[0];

			return once(`lattice ${level}`, () => {
				const frameWidth = Math.ceil(level * LATTICE.width * density);
				const image = new OffscreenCanvas(frameWidth * MAST_FRAMES, Math.ceil(level * LATTICE.height * density));
				image.getContext('2d').drawImage(latticeImage, 0, 0, image.width, image.height);

				return { image, frameWidth };
			});
		},
	};
};
