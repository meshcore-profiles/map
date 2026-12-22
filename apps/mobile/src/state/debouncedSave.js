// Saves the latest scheduled value once the changes pause for delayMs; flush() saves a waiting one at once.
export const createDebouncedSave = (save, delayMs) => {
	let timer = null;
	let waiting = null;

	const flush = () => {
		clearTimeout(timer);
		if (!waiting) return;

		const { value } = waiting;
		waiting = null;
		save(value);
	};

	const schedule = value => {
		clearTimeout(timer);
		waiting = { value };
		timer = setTimeout(flush, delayMs);
	};

	return { schedule, flush };
};
