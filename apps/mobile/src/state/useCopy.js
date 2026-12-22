import { useCallback } from 'react';
import { setStringAsync } from 'expo-clipboard';
import { useI18n } from '../i18n';
import { useToast } from '../ui/Toast';

export const useCopy = () => {
	const { t } = useI18n();
	const showToast = useToast();

	return useCallback(async (text, message = t('common:clipboard.copied')) => {
		try {
			if (!await setStringAsync(text)) throw new Error('Clipboard write failed');
			showToast(message);
		} catch (err) {
			console.warn('Not copied:', err.message);
			showToast(t('common:clipboard.failed'), { status: 'error' });
		}
	}, [showToast, t]);
};
