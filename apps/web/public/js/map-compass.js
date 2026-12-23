import { potatoMode } from './preferences.js';

// Below this many degrees the map counts as facing north, or as seen from straight above.
const TOLERANCE = 0.1;
// The dial leans less than the map, so it can still be read at the full tilt.
const DIAL_TILT = 0.65;

// Shown while the map is turned or tilted. The first click turns it north up, the next one shows it from straight above.
export const initMapCompass = ({ map, button }) => {
	const dial = button.querySelector('svg');
	const isTurned = () => Math.abs(map.getBearing()) >= TOLERANCE;

	const update = () => {
		button.hidden = !isTurned() && map.getPitch() < TOLERANCE;
		dial.style.transform = `perspective(140px) rotateX(${(map.getPitch() * DIAL_TILT).toFixed(1)}deg) rotateZ(${(-map.getBearing()).toFixed(1)}deg)`;
	};

	map.on('rotate', update);
	map.on('pitch', update);
	button.addEventListener('click', () => map.easeTo({ ...(isTurned() ? { bearing: 0 } : { pitch: 0 }), duration: 450, animate: !potatoMode }));
	update();
};
