import { normalizeRadioPresets, radioPresetName } from '/core/presets.js';
import { t } from './i18n.js';

let presets = [];

export const getPresetLabel = params => radioPresetName(presets, params, t);

export const getPresets = async signal => {
	if (presets.length) return presets;

	const res = await fetch('/api/v1/radio-presets', { signal });
	if (!res.ok) throw new Error(`Radio presets request failed (${res.status})`);

	presets = normalizeRadioPresets((await res.json()).data);

	presets.unshift({
		name: t('map:allPresetsOption'),
		params: {},
	});

	return presets;
};
