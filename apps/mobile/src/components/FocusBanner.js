import { useI18n } from '../i18n';
import { Notice } from '../ui/Notice';
import { SwipeUpDismiss } from '../ui/SwipeUpDismiss';

export const FocusBanner = ({ count, onClose }) => {
	const { t } = useI18n();

	return (
		<SwipeUpDismiss onDismissed={onClose}>
			<Notice message={t('map:nodes.highlighted', { count })} action={{ label: t('close'), onPress: onClose }} />
		</SwipeUpDismiss>
	);
};
