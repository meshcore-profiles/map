import { useCallback } from 'react';
import * as Clipboard from 'expo-clipboard';
import { API_BASE } from '../config';
import { useI18n } from '../i18n';
import { haptics } from '../ui/haptics';
import { useToast } from '../ui/Toast';

// Copies a link to the website with the given query and confirms it.
export const useShareLink = () => {
	const { t } = useI18n();
	const showToast = useToast();

	return useCallback(async (query, message = t('common:copiedToClipboard')) => {
		await Clipboard.setStringAsync(`${API_BASE}/?${query}`);
		haptics.success();
		showToast(message);
	}, [showToast, t]);
};
