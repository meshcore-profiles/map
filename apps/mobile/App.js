import { useEffect } from 'react';
import { LogBox } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { installMapRequestHeaders } from './src/data/mapRequests';
import { I18nProvider } from './src/i18n';
import { OnboardingScreen } from './src/onboarding/OnboardingScreen';
import { MapScreen } from './src/screens/MapScreen';
import { AppConfigProvider } from './src/state/AppConfigContext';
import { NodesProvider } from './src/state/NodesContext';
import { OfflineAreasProvider } from './src/state/OfflineAreasContext';
import { SettingsProvider, useSettings } from './src/state/SettingsContext';
import { useRadioPresetsRefresh } from './src/state/useRadioPresetsRefresh';
import { useErrorReporting } from './src/state/useErrorReporting';
import { ThemeProvider } from './src/state/ThemeContext';
import { DialogProvider } from './src/ui/Dialog';
import { ErrorBoundary } from './src/ui/ErrorBoundary';
import { ToastProvider } from './src/ui/Toast';
import { observeMotion } from './src/ui/systemMotion';

installMapRequestHeaders();

// A rejected basemap style is handled by the fallback chain; the dev toast for it would only cover the buttons in the bottom corner.
LogBox.ignoreLogs(['loading style failed', 'Basemap "']);

const Root = () => {
	useRadioPresetsRefresh();
	useErrorReporting();

	const { settings, guideOpen } = useSettings();

	return settings.onboardingDone && !guideOpen ? <MapScreen /> : <OnboardingScreen />;
};

export default function App() {
	useEffect(observeMotion, []);

	return (
		<SafeAreaProvider>
			<ErrorBoundary>
				<SettingsProvider>
					<ThemeProvider>
						<I18nProvider>
							<ToastProvider>
								<DialogProvider>
									<AppConfigProvider>
										<NodesProvider>
											<OfflineAreasProvider>
												<Root />
												<StatusBar style="light" />
											</OfflineAreasProvider>
										</NodesProvider>
									</AppConfigProvider>
								</DialogProvider>
							</ToastProvider>
						</I18nProvider>
					</ThemeProvider>
				</SettingsProvider>
			</ErrorBoundary>
		</SafeAreaProvider>
	);
}
