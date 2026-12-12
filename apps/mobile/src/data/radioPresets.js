import { useSyncExternalStore } from 'react';
import { createRadioPresetsStore } from '@meshcore-map/core/radio-presets';
import { getApiBase } from '../config';
import { readJson, writeJson } from '../storage/files';
import { getJson } from './http';

const FILE = 'radio-presets.json';

const store = createRadioPresetsStore({
	readSaved: () => readJson(FILE),
	save: copy => writeJson(FILE, copy),
	fetchData: () => getJson(`${getApiBase()}/api/v1/radio-presets`),
});

export const { refresh: refreshRadioPresets, refreshIfOlder: refreshRadioPresetsIfOlder } = store;

export const useRadioPresetsState = () => useSyncExternalStore(store.subscribe, store.getState);

const getPresets = () => store.getState().presets;

// null until something is known, an empty list when the presets cannot be had.
export const useRadioPresets = () => useSyncExternalStore(store.subscribe, getPresets);
