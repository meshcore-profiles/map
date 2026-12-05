import { useI18n } from '../i18n';
import { useOfflineDownload } from '../state/OfflineAreasContext';
import { Notice } from '../ui/Notice';

// The running download over the map, so it can be followed with the offline panel closed.
export const OfflineDownloadNotice = ({ onOpen }) => {
	const { t } = useI18n();
	const download = useOfflineDownload();
	if (!download) return null;

	const message = download.id
		? t('offlineAreas:notice', { name: download.name, percent: Math.floor(download.percent) })
		: t('offlineAreas:preparing');

	return <Notice loading message={message} progress={download.percent} action={{ label: t('offlineAreas:details'), onPress: onOpen }} />;
};
