import { Text } from 'react-native';
import { Button } from '@mobile/ui/Button';
import { PolicyButtons } from '../components/PolicyButtons';
import { BUGSNAG_API_KEY } from '../config';
import { useI18n } from '../i18n';
import { typography } from '../theme';
import { StepLayout } from './StepLayout';

export const PrivacyStep = ({ progress, nextLabel, onNext }) => {
	const { t } = useI18n();
	const footer = (
		<>
			<PolicyButtons />
			<Button label={nextLabel} onPress={onNext} />
		</>
	);

	return (
		<StepLayout progress={progress} title={t('onboarding:privacy.title')} footer={footer}>
			<Text style={typography.body}>{t('onboarding:privacy.text')}</Text>
			{BUGSNAG_API_KEY && <Text style={typography.body}>{t('onboarding:privacy.errorReporting')}</Text>}
			<Text style={typography.body}>{t('onboarding:privacy.terms')}</Text>
		</StepLayout>
	);
};
