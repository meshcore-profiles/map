import { radioValue } from './radio-filter-utils.js';

// The preset with the same frequency, spreading factor and bandwidth (the coding rate does not tell presets apart).
export const findPreset = (presets, { freq, sf, bw }) => presets.find(p => p.params.freq === freq && p.params.sf === sf && p.params.bw === bw);

// What a node's radio settings are called: the matching preset, "custom", or "no data" when the node does not report them.
export const radioPresetName = (presets, params, t) => {
	// The coding rate is left out, as in findPreset.
	if (['freq', 'sf', 'bw'].some(key => radioValue(params, key) === 'unknown')) return t('node:preset.noData');

	return findPreset(presets, params)?.name || t('node:preset.custom');
};

// Radio presets from /api/v1/radio-presets -> { name, desc, params }.
export const normalizeRadioPresets = data => data.map(p => ({
	name: p.title,
	desc: p.description,
	params: {
		freq: Number(p.frequency),
		bw: Number(p.bandwidth),
		sf: Number(p.spreadingFactor),
		cr: Number(p.codingRate),
	},
}));
