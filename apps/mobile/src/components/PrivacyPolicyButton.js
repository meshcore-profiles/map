import { Button } from '@mobile/ui/Button';
import { openLink } from '@mobile/ui/openLink';
import { useI18n } from '../i18n';

export const PrivacyPolicyButton = () => {
	const { language, t } = useI18n();
	const url = `https://sefinek.net${language === 'pl' ? '/pl' : ''}/projects/meshcore/map/mobile-app/privacy-policy`;

	return <Button variant="secondary" label={t('mobile:info.app.privacyPolicy')} onPress={() => openLink(url)} />;
};
