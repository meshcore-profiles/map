import { APPEARANCE_KEY } from './preferences.js';
import { readStoredJson, removeStored, writeStored } from './storage.js';

// The head of index.ejs has already applied the saved choices, before the first paint. An empty value is the default look and is not saved.
export const initAppearanceSettings = controls => {
	const root = document.documentElement;
	const chosen = { ...readStoredJson(APPEARANCE_KEY) };

	const choose = (name, value) => {
		if (value) {
			root.dataset[name] = value;
			chosen[name] = value;
		} else {
			delete root.dataset[name];
			delete chosen[name];
		}

		if (Object.keys(chosen).length) writeStored(APPEARANCE_KEY, JSON.stringify(chosen));
		else removeStored(APPEARANCE_KEY);
	};

	for (const control of controls) {
		const name = control.dataset.appearance;
		const saved = chosen[name] ?? '';
		const checkable = control.type === 'checkbox' || control.type === 'radio';
		if (checkable) control.checked = control.value === saved;
		else control.value = saved;

		control.addEventListener('change', () => choose(name, control.type === 'checkbox' && !control.checked ? '' : control.value));
	}
};
