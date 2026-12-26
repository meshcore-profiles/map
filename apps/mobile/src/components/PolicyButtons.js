import { appPrivacyUrl, termsUrl } from '@meshcore-map/core/sites';
import { Button } from '@mobile/ui/Button';
import { openLink } from '@mobile/ui/openLink';
import { useI18n } from '../i18n';

export const PolicyButtons = () => {
	const { language, t } = useI18n();

	return (
		<>
			<Button variant="secondary" label={t('legend:privacyPolicy')} onPress={() => openLink(appPrivacyUrl(language))} />
			<Button variant="secondary" label={t('legend:terms')} onPress={() => openLink(termsUrl(language))} />
		</>
	);
};
