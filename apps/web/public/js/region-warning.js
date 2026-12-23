import { t } from './i18n.js';
import { initModal } from './modal.js';
import * as ntools from './node-utils.js';

export const initRegionWarning = ({ apiUrl }) => {
	const cancelBtn = document.getElementById('region-warning-cancel');
	const sizeEl = document.getElementById('region-warning-size');
	let answer = null;
	const modal = initModal(null, 'region-warning-overlay', { onDismiss: () => answer(false) });

	document.getElementById('region-warning-confirm').addEventListener('click', () => {
		modal.close();
		answer(true);
	});
	cancelBtn.addEventListener('click', modal.dismiss);

	const fetchSize = async region => {
		try {
			const res = await fetch(apiUrl(region), { method: 'HEAD' });
			return Number(res.headers.get('Content-Length') || res.headers.get('X-Data-Length')) || 0;
		} catch {
			return 0;
		}
	};

	const ask = () => new Promise(resolve => {
		answer = resolve;
		modal.open();
		cancelBtn.focus();
	});

	return {
		async confirm(region) {
			const size = await fetchSize(region);
			sizeEl.textContent = size ? t('map:size.about', { size: ntools.formatBytes(size) }) : t('map:size.unknown');

			return ask();
		},
	};
};
