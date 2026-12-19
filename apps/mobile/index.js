import { registerRootComponent } from 'expo';
import App from './App';
import { syncBugSnag } from './src/bugsnag';
import { installErrorHandlers } from './src/state/crashStore';
import { loadSettings } from './src/storage/settings';

installErrorHandlers();
// As soon as the kept consent is read, so errors of the start and the setup guide are reported too; later changes go through useErrorReporting.
loadSettings()
	.then(({ errorReportingConsent }) => syncBugSnag(errorReportingConsent === true))
	.catch(err => console.warn('Error reporting not started:', err.message));

registerRootComponent(App);
