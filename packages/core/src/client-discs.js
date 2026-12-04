// The colored discs of client markers in the app, which draws them from images: the hue of the website marker rounded to a step, so a limited
// set of images covers every name.
import { getHueForName } from './node-utils.js';

export const DISC_HUE_STEP = 10;

export const discHue = name => Math.round(getHueForName(name) / DISC_HUE_STEP) * DISC_HUE_STEP % 360;

export const discColor = hue => `hsl(${hue}, 60%, 50%)`;

export const discImageName = hue => `client-disc-${hue}`;
