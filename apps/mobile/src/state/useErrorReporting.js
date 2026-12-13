import { useEffect } from 'react';
import { syncBugsnag } from '../bugsnag';
import { BUGSNAG_API_KEY } from '../config';
import { useSettings } from './SettingsContext';

// Starts error reporting once allowed: by the guide's step or the switch in the settings, never asked for elsewhere.
export const useErrorReporting = () => {
	const { settings } = useSettings();
	const consent = settings.errorReportingConsent;

	useEffect(() => {
		syncBugsnag(BUGSNAG_API_KEY, consent === true);
	}, [consent]);
};
