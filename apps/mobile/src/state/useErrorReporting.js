import { useEffect, useRef } from 'react';
import { syncBugsnag } from '../bugsnag';
import { BUGSNAG_API_KEY } from '../config';
import { useI18n } from '../i18n';
import { useDialog } from '../ui/Dialog';
import { useSettings } from './SettingsContext';

export const useErrorReporting = () => {
	const { settings, update } = useSettings();
	const { confirm } = useDialog();
	const { t } = useI18n();
	const consent = settings.errorReportingConsent;
	const asked = useRef(false);

	useEffect(() => {
		syncBugsnag(BUGSNAG_API_KEY, consent === true);
	}, [consent]);

	useEffect(() => {
		if (!BUGSNAG_API_KEY || consent !== null || asked.current) return;

		asked.current = true;
		confirm({
			title: t('mobile:errorConsent.title'),
			message: t('mobile:errorConsent.message'),
			confirmLabel: t('mobile:errorConsent.allow'),
			cancelLabel: t('mobile:errorConsent.decline'),
		}).then(accepted => update({ errorReportingConsent: accepted }));
	}, [consent, confirm, t, update]);
};
