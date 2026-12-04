const searchForm = document.getElementById('search-form');
const searchResults = document.getElementById('search-results');
const filterMenu = document.getElementById('node-filter');

// Places a dropdown under its anchor; the search results and the filters hang under the search field.
export const positionDropdown = (el, anchor = searchForm, { fullWidthOnMobile = true } = {}) => {
	const rect = anchor.getBoundingClientRect();
	el.style.top = `${rect.bottom + 10}px`;

	if (el === filterMenu) {
		const availableHeight = window.innerHeight - rect.bottom - 24;
		el.style.maxHeight = `${Math.max(0, Math.min(780, availableHeight))}px`;
	}

	if (el === searchResults) {
		el.style.left = `${rect.left}px`;
		el.style.right = 'auto';
		el.style.width = `${rect.width}px`;
		el.style.maxWidth = 'none';
	}
	else if (fullWidthOnMobile && el !== filterMenu && window.innerWidth <= 800) {
		el.style.left = '14px';
		el.style.right = '14px';
		el.style.width = 'auto';
	}
	else {
		el.style.left = 'auto';
		el.style.width = '';

		const idealRight = window.innerWidth - rect.right;
		const maxRight = window.innerWidth - el.offsetWidth - 14;
		el.style.right = `${Math.min(idealRight, maxRight)}px`;
	}
};
