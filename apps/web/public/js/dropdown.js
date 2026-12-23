// position places the open menu; it runs again whenever the window changes its size.
export const initDropdown = ({ toggle, menu, position }) => {
	const setOpen = open => {
		menu.hidden = !open;
		toggle.setAttribute('aria-expanded', String(open));
		if (open) position();
	};

	const close = () => {
		if (menu.hidden) return;

		// Read before hiding: the browser takes the focus off a hidden element.
		const hadFocus = menu.contains(document.activeElement);
		setOpen(false);
		if (hadFocus) toggle.focus();
	};

	const closeWhenOutside = ({ target }) => {
		if (!menu.contains(target) && !toggle.contains(target)) close();
	};

	const closeOnEscape = ({ key }) => {
		if (key === 'Escape') close();
	};

	toggle.addEventListener('click', () => {
		if (menu.hidden) setOpen(true);
		else close();
	});
	toggle.addEventListener('keydown', closeOnEscape);
	menu.addEventListener('keydown', closeOnEscape);
	document.addEventListener('click', closeWhenOutside);
	document.addEventListener('focusin', closeWhenOutside);
	window.addEventListener('resize', () => {
		if (!menu.hidden) position();
	});

	return { close };
};
