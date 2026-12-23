import { initDropdown } from './dropdown.js';
import { positionDropdown } from './dropdown-position.js';

// The language dropdown of the header; sites without a switcher have none.
export const initLanguageMenu = () => {
	const toggle = document.getElementById('lang-toggle');
	const menu = document.getElementById('lang-menu');
	if (!toggle || !menu) return;

	initDropdown({ toggle, menu, position: () => positionDropdown(menu, toggle, { fullWidthOnMobile: false }) });

	// The links are plain paths for crawlers; a normal click goes through ?setlang= so the choice is stored in the cookie.
	menu.addEventListener('click', e => {
		const link = e.target.closest('a[data-setlang]');
		if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		const url = new URL(link.href);
		url.search = location.search;
		url.searchParams.set('setlang', link.dataset.setlang);
		location.assign(url);
	});

	menu.addEventListener('keydown', e => {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		const links = [...menu.querySelectorAll('a')];
		const index = links.indexOf(document.activeElement);
		links[(index + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length].focus();
	});

	toggle.addEventListener('keydown', e => {
		if (e.key !== 'ArrowDown') return;
		e.preventDefault();
		if (menu.hidden) toggle.click();
		menu.querySelector('a').focus();
	});
};
