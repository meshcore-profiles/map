import { COPY_FEEDBACK_MS } from '/core/toast.js';
import { t } from './i18n.js';

const timers = new WeakMap();

const setCopied = (button, copied) => {
	button.querySelector('use').setAttribute('href', `/icons/icons.svg#${copied ? 'check' : 'copy'}`);
	button.classList.toggle('copied', copied);
	button.setAttribute('aria-label', copied ? t('common:clipboard.copied') : button.title);
};

export const resetCopied = button => {
	clearTimeout(timers.get(button));
	setCopied(button, false);
};

export const markCopied = button => {
	clearTimeout(timers.get(button));
	setCopied(button, true);
	timers.set(button, setTimeout(() => setCopied(button, false), COPY_FEEDBACK_MS));
};
