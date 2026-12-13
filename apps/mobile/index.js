import { registerRootComponent } from 'expo';
import App from './App';
import { syncBugsnag } from './src/bugsnag';
import { BUGSNAG_API_KEY } from './src/config';
import { installErrorHandlers } from './src/state/crashStore';
import { loadSettings } from './src/storage/settings';

installErrorHandlers();
// As soon as the kept consent is read, so errors of the start and the setup guide are reported too; later changes go through useErrorReporting.
loadSettings()
	.then(({ errorReportingConsent }) => syncBugsnag(BUGSNAG_API_KEY, errorReportingConsent === true))
	.catch(err => console.warn('Error reporting not started:', err.message));

registerRootComponent(App);
