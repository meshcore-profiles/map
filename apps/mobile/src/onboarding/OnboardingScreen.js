import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mayBeFromPoland } from '@meshcore-map/core/home-location';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { regionForLocale } from '@meshcore-map/core/sites';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { deviceLocale } from '../i18n/deviceLocale';
import { useLiveLocation } from '../location/useLiveLocation';
import { useBasemap } from '../screens/useBasemap';
import { useAppConfig } from '../state/AppConfigContext';
import { useNodesStatus } from '../state/NodesContext';
import { useOfflineDownload } from '../state/OfflineAreasContext';
import { useSettings } from '../state/SettingsContext';
import { ThemeProvider } from '../state/ThemeContext';
import { colors, spacing } from '../theme';
import { ToastViewport } from '../ui/Toast';
import { useHardwareBack } from '../ui/useHardwareBack';
import { ConsentStep } from './ConsentStep';
import { LocationStep } from './LocationStep';
import { NodesStep } from './NodesStep';
import { OfflineStep } from './OfflineStep';
import { BackdropContext, SetupBackground } from './SetupBackground';
import { SetupMap } from './SetupMap';
import { OverMapContext } from './StepLayout';
import { WelcomeStep } from './WelcomeStep';

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: colors.bg },
	page: { flex: 1 },
	dock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});

const STEPS = { welcome: WelcomeStep, location: LocationStep, nodes: NodesStep, offline: OfflineStep, consent: ConsentStep };

// Save choices as the user makes them and mark onboarding complete at the end.
export const OnboardingScreen = () => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const config = useAppConfig();
	const nodesStatus = useNodesStatus();
	const download = useOfflineDownload();
	const insets = useSafeAreaInsets();
	const [step, setStep] = useState('welcome');
	const [picking, setPicking] = useState(false);
	const [area, setArea] = useState(null);
	const [covered, setCovered] = useState(0);
	const backdropRef = useRef(null);
	// Track foreground location during setup so later readings can replace the initial fix.
	const { position } = useLiveLocation();

	const offerRegion = mayBeFromPoland(regionForLocale(deviceLocale()), settings.location);
	const included = {
		offline: canDownloadAreas && settings.location !== null,
		consent: Boolean(config?.bugsnagApiKey),
	};
	const steps = Object.keys(STEPS).filter(id => included[id] !== false);
	const index = steps.indexOf(step);
	const last = index === steps.length - 1;

	const overMap = picking || step === 'offline' || (step === 'location' && settings.location !== null);
	// Held here so the loaded style outlives the map, which is not on every step. Nothing is fetched before a step shows the map.
	const basemap = useBasemap({ config, settings, update, enabled: overMap });

	const back = () => setStep(steps[index - 1]);
	const next = () => {
		if (last) {
			update({ onboardingDone: true });
			return;
		}

		// Reset the region if a new location makes the Poland-only option unavailable.
		if (step === 'location' && !offerRegion) update({ region: 'all' });
		setStep(steps[index + 1]);
	};

	const waiting = (step === 'nodes' && isSyncing(nodesStatus)) || (step === 'offline' && download !== null);
	const canGoBack = index > 0 && !waiting;

	// Intercept the Android Back button during downloads so it cannot close the app.
	useHardwareBack(!picking && index > 0, () => canGoBack && back());

	const place = point => {
		update({ location: { ...point, source: 'manual' } });
		setPicking(false);
	};

	const Step = STEPS[step];

	return (
		<ThemeProvider region="all">
			<View style={styles.root}>
				{overMap
					? <SetupMap basemap={basemap} position={position} area={area} covered={covered} picking={picking} onPick={place} onCancelPick={() => setPicking(false)} />
					: <SetupBackground targetRef={backdropRef} />}
				{!picking && (
					<View style={overMap ? styles.dock : styles.page} onLayout={event => setCovered(Math.round(event.nativeEvent.layout.height))}>
						<OverMapContext.Provider value={overMap}>
							<BackdropContext.Provider value={overMap ? null : backdropRef}>
								<Step key={step} position={position} progress={{ index, count: steps.length, onBack: canGoBack ? back : null }} offerRegion={offerRegion} nextLabel={t(last ? 'mobile:onboarding.open' : 'mobile:onboarding.next')} onNext={next} onPickOnMap={() => setPicking(true)} onPreviewArea={setArea} />
							</BackdropContext.Provider>
						</OverMapContext.Provider>
					</View>
				)}
				{!picking && <ToastViewport top={insets.top + spacing.sm} />}
			</View>
		</ThemeProvider>
	);
};
