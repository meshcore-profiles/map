// The contact link of a node is not part of the node set, so it is fetched when it is asked for.
const fetchLink = async publicKey => {
	const res = await fetch(`/api/v1/node-link/${publicKey}`);
	if (!res.ok) throw new Error(`Node link request failed (${res.status})`);

	const { data } = await res.json();
	return `meshcore://${data.link}`;
};

export const copyNodeLink = publicKey => {
	const link = fetchLink(publicKey);

	// Safari allows writing to the clipboard only right within the click, so the pending text is handed over instead of awaited.
	if (window.ClipboardItem && navigator.clipboard.write) {
		return navigator.clipboard.write([new ClipboardItem({ 'text/plain': link.then(text => new Blob([text], { type: 'text/plain' })) })]);
	}

	return link.then(text => navigator.clipboard.writeText(text));
};
