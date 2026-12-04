import { Directory, File, Paths } from 'expo-file-system';

const dir = new Directory(Paths.document, 'meshcore');

export const fileOf = name => {
	if (!dir.exists) dir.create({ intermediates: true });
	return new File(dir, name);
};

export const readJson = async name => {
	const file = fileOf(name);
	if (!file.exists) return null;

	try {
		return JSON.parse(await file.text());
	} catch {
		return null;
	}
};

export const deleteFile = name => {
	const file = fileOf(name);
	if (file.exists) file.delete();
};

let writes = 0;

// Written beside the file and moved over it, so a process killed halfway leaves the previous content instead of a broken file.
const replaceFile = async (name, text) => {
	const tmp = fileOf(`${name}.${++writes}.tmp`);
	let moved = false;
	try {
		tmp.create({ overwrite: true });
		await tmp.write(text);
		await tmp.move(fileOf(name), { overwrite: true });
		moved = true;
	} finally {
		// move() re-points the instance at the destination, so only a file that was not moved is cleaned up.
		if (!moved && tmp.exists) tmp.delete();
	}
};

const queues = new Map();

// Writes of one file run one after another, in the order they were asked for.
export const writeJson = (name, value) => {
	const text = JSON.stringify(value);
	const run = () => replaceFile(name, text);
	const task = (queues.get(name) ?? Promise.resolve()).then(run, run);
	queues.set(name, task);

	return task;
};
