import { potatoMode } from './preferences.js';

export const systemReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)');

export const isMotionReduced = () => {
	const { motion } = document.documentElement.dataset;
	return motion ? motion === 'off' : systemReducedMotion().matches;
};

export const animationsEnabled = () => !potatoMode && !isMotionReduced();

// Without "essential" MapLibre would follow the system on its own, against the choice in the settings.
export const cameraMotion = (animate = true) => ({ animate: animate && animationsEnabled(), essential: true });
