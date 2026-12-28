import { t } from './i18n.js';
import { initModal } from './modal.js';
import * as ntools from './node-utils.js';

const SIZE_TIMEOUT_MS = 3000;

export const initRegionWarning = ({ apiUrl }) => {
	const cancelBtn = document.getElementById('region-warning-cancel');
	const textEl = document.getElementById('region-warning-text');
	const sizeEl = document.getElementById('region-warning-size');
	const unknownTextEl = document.getElementById('region-warning-text-unknown');
	let answer = null;
	const modal = initModal(null, 'region-warning-overlay', { onDismiss: () => answer(false) });

	document.getElementById('region-warning-confirm').addEventListener('click', () => {
		modal.close();
		answer(true);
	});
	cancelBtn.addEventListener('click', modal.dismiss);

	const fetchSize = async region => {
		try {
			const res = await fetch(apiUrl(region), { method: 'HEAD', signal: AbortSignal.timeout(SIZE_TIMEOUT_MS) });
			if (!res.ok) return 0;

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
			if (size) sizeEl.textContent = t('map:size.about', { size: ntools.formatBytes(size) });
			textEl.hidden = !size;
			unknownTextEl.hidden = Boolean(size);

			return ask();
		},
	};
};
