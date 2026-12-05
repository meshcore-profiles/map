import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { InfoCard, InfoRow } from './parts';
import { StepLayout } from './StepLayout';

// Both answers look the same: consent must be as easy to refuse as to give.
export const ConsentStep = ({ progress, onNext }) => {
	const { t } = useI18n();
	const { update } = useSettings();

	const answer = errorReportingConsent => {
		update({ errorReportingConsent });
		onNext();
	};

	const footer = (
		<>
			<Button variant="secondary" label={t('mobile:errorConsent.allow')} onPress={() => answer(true)} />
			<Button variant="secondary" label={t('mobile:errorConsent.decline')} onPress={() => answer(false)} />
		</>
	);

	return (
		<StepLayout progress={progress} icon="warning" title={t('mobile:errorConsent.title')} text={t('onboarding:consent.text')} footer={footer}>
			<InfoCard>
				<InfoRow icon="check" title={t('onboarding:consent.sent.title')} info={t('onboarding:consent.sent.info')} />
				<InfoRow icon="close" title={t('onboarding:consent.notSent.title')} info={t('onboarding:consent.notSent.info')} />
			</InfoCard>
			<Hint>{t('onboarding:consent.note')}</Hint>
		</StepLayout>
	);
};
