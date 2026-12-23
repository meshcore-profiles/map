// To be called for a Tab key pressed while a dialog is open: the focus goes around inside it.
export const trapFocus = (event, dialog) => {
	const focusable = [...dialog.querySelectorAll('button, a[href], iframe')].filter(element => element.offsetParent !== null);
	if (!focusable.length) return;

	const { activeElement } = document;
	const [first, last] = [focusable[0], focusable.at(-1)];
	const edge = event.shiftKey ? first : last;
	if (activeElement !== edge && dialog.contains(activeElement)) return;

	event.preventDefault();
	(event.shiftKey ? last : first).focus();
};
