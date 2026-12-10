import { useCallback } from 'react';
import { useI18n } from './index';

// When something was downloaded, as the clock of today or the date with the clock.
export const useDownloadTime = () => {
	const { formatDate, formatTime, t } = useI18n();

	return useCallback(time => {
		const date = new Date(time);
		const clock = formatTime(date);

		return date.toDateString() === new Date().toDateString() ? t('mobile:nodeData.today', { time: clock }) : `${formatDate(date)}, ${clock}`;
	}, [formatDate, formatTime, t]);
};
