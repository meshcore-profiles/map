import { useCallback } from 'react';
import * as Clipboard from 'expo-clipboard';
import { getApiBase } from '../config';
import { useI18n } from '../i18n';
import { haptics } from '../ui/haptics';
import { useToast } from '../ui/Toast';

export const useShareLink = () => {
	const { t } = useI18n();
	const showToast = useToast();

	return useCallback(async (query, message = t('common:clipboard.copied')) => {
		await Clipboard.setStringAsync(`${getApiBase()}/?${query}`);
		haptics.success();
		showToast(message);
	}, [showToast, t]);
};
