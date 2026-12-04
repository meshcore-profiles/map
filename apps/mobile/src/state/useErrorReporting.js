import { useEffect, useRef } from 'react';
import { syncBugsnag } from '../bugsnag';
import { useI18n } from '../i18n';
import { useDialog } from '../ui/Dialog';
import { useAppConfig } from './AppConfigContext';
import { useSettings } from './SettingsContext';

// Error reporting runs only with the user's consent: they are asked once, when the server offers reporting, and can change the answer in the settings.
export const useErrorReporting = () => {
	const apiKey = useAppConfig()?.bugsnagApiKey;
	const { settings, update } = useSettings();
	const { confirm } = useDialog();
	const { t } = useI18n();
	const consent = settings.errorReportingConsent;
	const asked = useRef(false);

	useEffect(() => {
		syncBugsnag(apiKey, consent === true);
	}, [apiKey, consent]);

	useEffect(() => {
		if (!apiKey || consent !== null || asked.current) return;

		asked.current = true;
		confirm({
			title: t('mobile:errorConsent.title'),
			message: t('mobile:errorConsent.message'),
			confirmLabel: t('mobile:errorConsent.allow'),
			cancelLabel: t('mobile:errorConsent.decline'),
		}).then(accepted => update({ errorReportingConsent: accepted }));
	}, [apiKey, consent, confirm, t, update]);
};
