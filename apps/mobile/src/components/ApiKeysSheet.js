import { useI18n } from '../i18n';
import { Sheet } from '../ui/Sheet';
import { ApiKeysSection } from './ApiKeysSection';

export const ApiKeysSheet = ({ onClose }) => {
	const { t } = useI18n();

	return (
		<Sheet memoryKey="keys" title={t('settings:apiKeys.label')} onClose={onClose}>
			<ApiKeysSection />
		</Sheet>
	);
};
