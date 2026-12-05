import { useI18n } from '../i18n';
import { Sheet } from '../ui/Sheet';
import { ApiKeysSection } from './ApiKeysSection';

// The API keys on their own, opened from a map that needs one.
export const ApiKeysSheet = ({ visible, onClose }) => {
	const { t } = useI18n();

	return (
		<Sheet visible={visible} title={t('settings:apiKeys.label')} onClose={onClose}>
			<ApiKeysSection />
		</Sheet>
	);
};
