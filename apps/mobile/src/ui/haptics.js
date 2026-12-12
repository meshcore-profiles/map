import * as Haptics from 'expo-haptics';
import { Vibration } from 'react-native';

let enabled = true;

// Touch feedback: light, felt under the finger.
const run = effect => {
	if (enabled) effect().catch(err => console.warn('Haptic feedback failed:', err.message));
};

const impact = style => () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle[style]);

// Messages: each has its own rhythm, so it is told apart without looking. expo-haptics is too weak and too alike for that.
// pattern: [wait, buzz, pause, buzz, ...] in milliseconds.
const buzz = pattern => {
	if (enabled) Vibration.vibrate(pattern);
};

export const setHapticsEnabled = value => {
	enabled = value;
};

// The same file in the MeshCore Map and MeshCore Flasher apps; keep them identical.
export const haptics = {
	tap: () => run(impact('Light')),
	confirm: () => run(impact('Medium')),
	select: () => run(Haptics.selectionAsync),
	// .
	info: () => buzz([0, 70]),
	// . ___
	success: () => buzz([0, 50, 80, 220]),
	// ___ ___
	warning: () => buzz([0, 300, 200, 300]),
	// . . . .
	error: () => buzz([0, 70, 60, 70, 60, 70, 60, 70]),
	// Ticks that speed up into a long one: something got unlocked.
	developer: () => buzz([0, 30, 180, 30, 130, 30, 90, 30, 60, 30, 40, 350]),
	// The longest one: the app broke.
	crash: () => buzz([0, 500, 100, 500, 100, 800]),
};
