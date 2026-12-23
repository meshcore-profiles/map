import { markCopied } from './copy-feedback.js';
import { initModal } from './modal.js';
import { dismissToast, showToast } from './toast.js';
import { t } from './i18n.js';

export const initNodeActions = () => {
	const errorText = document.getElementById('contact-error-text');
	const errorModal = initModal(null, 'contact-error-overlay', { closeOnOutsideClick: true });
	document.getElementById('contact-error-close-btn').addEventListener('click', () => errorModal.close());

	document.addEventListener('click', e => {
		const button = e.target.closest('.copy-link-btn, .copy-icon-btn');
		if (!button) return;

		navigator.clipboard.writeText(button.dataset.copyValue).then(() => {
			if (button.classList.contains('copy-icon-btn')) markCopied(button);
			else showToast(t('common:clipboard.copied'));
		}).catch(err => {
			console.error('Failed to copy:', err);
			showToast(t('common:clipboard.failed'), { status: 'error' });
		});
	});

	const showContactError = detail => {
		errorText.textContent = detail ? `${t('node:contact.error.message')} (${detail})` : t('node:contact.error.message');
		errorModal.open();
	};

	document.addEventListener('click', e => {
		const link = e.target.closest('a[data-meshcore-link]');
		if (!link) return;

		e.preventDefault();

		try {
			window.location.href = link.href;
		} catch (err) {
			showContactError(err.message);
			return;
		}

		const launchingToast = showToast(t('node:contact.launching'), { duration: 0, status: 'loading' });

		let left = false;
		const timer = setTimeout(() => {
			cleanup();
			dismissToast(launchingToast);
			if (!left) showContactError();
		}, 1000);

		function cleanup() {
			clearTimeout(timer);
			window.removeEventListener('blur', onLeave);
			document.removeEventListener('visibilitychange', onLeave);
		}

		function onLeave() {
			left = true;
			cleanup();
			dismissToast(launchingToast);
		}

		window.addEventListener('blur', onLeave);
		document.addEventListener('visibilitychange', onLeave);
	});
};
