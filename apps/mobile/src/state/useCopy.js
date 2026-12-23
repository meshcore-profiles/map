import { useCallback } from 'react';
import { copyText } from '@mobile/ui/copyText';
import { useI18n } from '../i18n';
import { useToast } from '../ui/Toast';

export const useCopy = () => {
	const { t } = useI18n();
	const showToast = useToast();

	return useCallback(async (text, message = t('common:clipboard.copied')) => {
		try {
			await copyText(text);
			showToast(message);
		} catch (err) {
			console.warn('Not copied:', err.message);
			showToast(t('common:clipboard.failed'), { status: 'error' });
		}
	}, [showToast, t]);
};
