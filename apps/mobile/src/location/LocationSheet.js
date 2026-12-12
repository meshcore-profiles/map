import { useI18n } from '../i18n';
import { Sheet } from '../ui/Sheet';
import { LocationSettings } from './LocationSettings';

export const LocationSheet = ({ position, onClose, onPickOnMap, onLocated }) => {
	const { t } = useI18n();

	return (
		<Sheet memoryKey="location" title={t('location:title')} onClose={onClose}>
			<LocationSettings position={position} onPickOnMap={onPickOnMap} onLocated={onLocated} />
		</Sheet>
	);
};
