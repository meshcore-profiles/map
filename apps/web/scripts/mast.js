import { writeFileSync } from 'node:fs';
import path from 'node:path';

// Draws the lattice mast of the 3D view as a strip of frames, one for each heading. A square mast looks the same after a quarter turn.
// The size of a frame and their number are also in public/css/map/masts.css, public/js/node-markers.js and public/js/mast-sprites.js.
const FRAMES = 36;
const FRAME = { width: 44, height: 142, centerX: 22, groundY: 128 };

// How much of the depth is left at the pitch the masts are drawn for (cos 60°).
const DEPTH = 0.5;
// At heading 0 two faces of a different width are seen, never one straight from the front.
const BASE_TURN = 28;
const FOOT = 12.5;
const TOP = 2.6;
const TOP_HEIGHT = 120;
const LEVELS = [0, 27, 50, 69, 85, 98, 109.5, TOP_HEIGHT];
const CAP = { scale: 1.5, thickness: 2 };

// From the lower left of the screen, like the light MapLibre puts on buildings.
const LIGHT = [-0.8, -0.6];
const RED = [222, 48, 62];
const WHITE = [246, 248, 252];
const DARK = [44, 52, 72];

const round = value => String(Math.round(value * 10) / 10);
const hex = color => `#${color.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
const mix = (color, other, amount) => color.map((value, i) => value + (other[i] - value) * amount);

const halfSide = height => FOOT + (TOP - FOOT) * height / TOP_HEIGHT;

// Directions on the ground: [to the right, away from the viewer].
const directionAt = degrees => [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)];
const isFront = ([, away]) => away < 0;

// Those at the back are darker, so the front stands out against them.
const shade = (color, [right, away]) => {
	const light = right * LIGHT[0] + away * LIGHT[1];
	return hex(mix(color, DARK, (isFront([right, away]) ? 0.24 : 0.5) - 0.24 * light));
};

const drawFrame = turn => {
	const corner = (i, height, scale = 1) => {
		const [right, away] = directionAt(turn + 45 + i * 90);
		const reach = halfSide(height) * Math.SQRT2 * scale;
		return [FRAME.centerX + right * reach, FRAME.groundY - height - away * reach * DEPTH];
	};
	const point = position => position.map(round).join(' ');
	const line = (...points) => `M${points.map(point).join('L')}`;
	const polygon = (fill, points) => `<path fill="${fill}" d="${line(...points)}z"/>`;
	const stroke = (color, width, d) => `<path stroke="${color}" stroke-width="${width}" d="${d}"/>`;

	const corners = [0, 1, 2, 3].map(i => ({ i, direction: directionAt(turn + 45 + i * 90) }));
	const faces = [0, 1, 2, 3].map(i => ({ i, direction: directionAt(turn + 90 + i * 90) }));
	const farFirst = (a, b) => b.direction[1] - a.direction[1];
	const panels = LEVELS.slice(1).map((top, i) => ({ bottom: LEVELS[i], top, color: i % 2 ? WHITE : RED }));

	const drawFace = ({ i, direction }) => {
		const front = isFront(direction);
		const braces = [RED, WHITE].map(color => stroke(shade(color, direction), front ? 1.3 : 0.9, panels.filter(panel => panel.color === color).map(({ bottom, top }) => line(corner(i, bottom), corner(i + 1, top)) + line(corner(i + 1, bottom), corner(i, top)) + line(corner(i, top), corner(i + 1, top))).join('')));
		if (!front) return braces.join('');

		const outline = [corner(i, 0), corner(i, TOP_HEIGHT), corner(i + 1, TOP_HEIGHT), corner(i + 1, 0)];
		const darkness = 0.1 - 0.16 * (direction[0] * LIGHT[0] + direction[1] * LIGHT[1]);
		return `<path fill="${hex(DARK)}" fill-opacity="${Math.max(0.04, darkness).toFixed(2)}" d="${line(...outline)}z"/>${braces.join('')}`;
	};

	const drawLeg = ({ i, direction }) => {
		const width = isFront(direction) ? 2.4 : 1.7;
		return stroke(hex(DARK), width + 0.9, line(corner(i, 0), corner(i, TOP_HEIGHT)))
			+ [RED, WHITE].map(color => stroke(shade(color, direction), width, panels.filter(panel => panel.color === color).map(({ bottom, top }) => line(corner(i, bottom), corner(i, top))).join(''))).join('');
	};

	const drawBlock = ({ i }) => {
		const [x, y] = corner(i, 0);
		const at = (k, height) => {
			const [right, away] = directionAt(turn + 45 + k * 90);
			return [x + right * 3.6, y - height - away * 3.6 * DEPTH];
		};
		const sides = faces.filter(({ direction }) => isFront(direction)).map(({ i: k, direction }) => polygon(shade([176, 183, 196], direction), [at(k, -1), at(k + 1, -1), at(k + 1, 1.5), at(k, 1.5)]));
		return sides.join('') + polygon('#d5dae3', [0, 1, 2, 3].map(k => at(k, 1.5)));
	};

	const drawCap = () => {
		const { scale, thickness } = CAP;
		const at = (k, lift) => {
			const [x, y] = corner(k, TOP_HEIGHT, scale);
			return [x, y - lift];
		};
		const sides = faces.filter(({ direction }) => isFront(direction)).map(({ i, direction }) => polygon(shade([150, 159, 176], direction), [at(i, 0), at(i + 1, 0), at(i + 1, thickness), at(i, thickness)]));
		return sides.join('') + polygon('#e3e7ee', [0, 1, 2, 3].map(k => at(k, thickness)));
	};

	const back = item => !isFront(item.direction);
	const front = item => isFront(item.direction);
	corners.sort(farFirst);
	faces.sort(farFirst);

	return [
		...corners.map(drawBlock),
		...faces.filter(back).map(drawFace),
		...corners.filter(back).map(drawLeg),
		...faces.filter(front).map(drawFace),
		...corners.filter(front).map(drawLeg),
		drawCap(),
		stroke(hex(DARK), 3, `M${FRAME.centerX} ${FRAME.groundY - TOP_HEIGHT - 2}V2`),
		stroke('#e9edf3', 1.8, `M${FRAME.centerX} ${FRAME.groundY - TOP_HEIGHT - 2}V2`),
	].join('');
};

const frames = Array.from({ length: FRAMES }, (_, i) => `\t<g transform="translate(${i * FRAME.width})">${drawFrame(BASE_TURN + i * 90 / FRAMES)}</g>`);

writeFileSync(path.join(import.meta.dirname, '../public/icons/mast.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAMES * FRAME.width}" height="${FRAME.height}" viewBox="0 0 ${FRAMES * FRAME.width} ${FRAME.height}" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
${frames.join('\n')}
</svg>
`);
