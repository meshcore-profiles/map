// localStorage that never throws: with storage blocked or full the map works, it only remembers nothing.
export const readStored = key => {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
};

export const readStoredJson = key => {
	try {
		return JSON.parse(readStored(key));
	} catch {
		return null;
	}
};

export const writeStored = (key, value) => {
	try {
		localStorage.setItem(key, value);
	} catch { /* storage unavailable */ }
};

export const removeStored = key => {
	try {
		localStorage.removeItem(key);
	} catch { /* storage unavailable */ }
};
