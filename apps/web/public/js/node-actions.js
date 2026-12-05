import { COPY_FEEDBACK_MS } from '/core/toast.js';
import { initModal } from './modal.js';
import { copyNodeLink } from './node-link.js';
import { dismissToast, showToast } from './toast.js';
import { t } from './i18n.js';

// An icon button shows a check mark for a moment after copying, then goes back to the copy icon.
const markCopied = button => {
	const use = button.querySelector('use');
	if (!use) return;

	clearTimeout(button.copiedTimer);
	use.setAttribute('href', '/icons/icons.svg#check');
	button.classList.add('copied');
	button.copiedTimer = setTimeout(() => {
		use.setAttribute('href', '/icons/icons.svg#copy');
		button.classList.remove('copied');
	}, COPY_FEEDBACK_MS);
};

// The buttons of node details: copying, and adding the contact in the MeshCore app.
export const initNodeActions = () => {
	const errorText = document.getElementById('contact-error-text');
	const errorModal = initModal(null, 'contact-error-overlay', { closeOnOutsideClick: true });
	document.getElementById('contact-error-close-btn').addEventListener('click', () => errorModal.close());

	document.addEventListener('click', e => {
		const button = e.target.closest('.copy-link-btn, .copy-icon-btn');
		if (!button) return;

		const { copyValue, copyNodeLink: publicKey } = button.dataset;
		const copying = publicKey ? copyNodeLink(publicKey) : navigator.clipboard.writeText(copyValue);
		copying.then(() => {
			showToast(t('common:clipboard.copied'));
			markCopied(button);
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
