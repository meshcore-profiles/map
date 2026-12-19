import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { openLink } from '../ui/openLink';

export const PrivacyPolicyButton = () => {
	const { language, t } = useI18n();
	const url = `https://sefinek.net${language === 'pl' ? '/pl' : ''}/projects/meshcore/map/mobile-app/privacy-policy`;

	return <Button variant="secondary" label={t('mobile:info.app.privacyPolicy')} onPress={() => openLink(url)} />;
};
