import { useI18n } from '../i18n';
import { Notice } from '../ui/Notice';
import { SwipeUpDismiss } from '../ui/SwipeUpDismiss';

// Tells that only a chosen set of nodes is shown ("Show on map" in the statistics, or a link); closing it (the button or a swipe up) brings the filtered map back.
export const FocusBanner = ({ count, onClose }) => {
	const { t, tRaw, plural } = useI18n();

	return (
		<SwipeUpDismiss onDismissed={onClose}>
			<Notice message={t('map:highlightedNodes', { count, unit: plural(count, tRaw('map:newNodeUnit')) })} action={{ label: t('close'), onPress: onClose }} />
		</SwipeUpDismiss>
	);
};
