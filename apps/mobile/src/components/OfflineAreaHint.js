import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useSettings } from '../state/SettingsContext';
import { Notice } from '../ui/Notice';
import { SwipeUpDismiss } from '../ui/SwipeUpDismiss';

// Suggests saving an area while none is saved, since only a saved one is sure to show without a connection. Taking it up or swiping it away ends it for good.
export const OfflineAreaHint = ({ onDownload }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const { areas, loaded } = useOfflineAreas();
	const download = useOfflineDownload();
	if (!canDownloadAreas || !loaded || areas.length > 0 || download || settings.offlineHintDismissed) return null;

	const dismiss = () => update({ offlineHintDismissed: true });
	const accept = () => {
		dismiss();
		onDownload();
	};

	return (
		<SwipeUpDismiss onDismissed={dismiss}>
			<Notice message={t('mobile:offlineAreas.hint')} action={{ label: t('mobile:offlineAreas.hintAction'), onPress: accept }} />
		</SwipeUpDismiss>
	);
};
