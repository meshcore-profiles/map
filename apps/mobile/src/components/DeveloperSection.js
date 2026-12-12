import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppConfig } from '../state/AppConfigContext';
import { useSettings } from '../state/SettingsContext';
import { colors, spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { ICONS } from '../ui/iconData';
import { ValueRow } from '../ui/Layout';
import { Collapsible, Group } from '../ui/Section';
import { useToast } from '../ui/Toast';

const styles = StyleSheet.create({
	buttons: { gap: spacing.sm },
	grid: { flexDirection: 'row', flexWrap: 'wrap' },
	cell: { width: '25%', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: 2 },
	cellName: { ...typography.caption, fontSize: 10, textAlign: 'center' },
});

const ICON_NAMES = Object.keys(ICONS);
const TOASTS = [['Success', 'success', 'The node list was saved.'], ['Info', 'info', 'The map style changed.'], ['Warning', 'warning', 'No connection. The kept data is used.'], ['Error', 'error', 'The area could not be downloaded.']];

// Renders a component that fails on purpose, for the error boundary to catch.
const Bomb = () => {
	throw new Error('Test: an error while rendering');
};

// What the crash tests will do, from the build and the reporting settings: reports leave the phone only from a release build, with the user's consent and the server's key.
const describeReporting = (hasKey, consent) => {
	if (__DEV__) return 'development build: nothing is sent';
	if (!hasKey) return 'the server gave no key: nothing is sent';
	return consent === true ? 'on: test crashes are sent' : 'off: no consent given, nothing is sent';
};

// The developer tools of the settings, shown once developer mode is on (the version at the bottom of the settings, tapped seven times). Plain English on purpose: not for users.
export const DeveloperSection = () => {
	const { settings, update } = useSettings();
	const config = useAppConfig();
	const toast = useToast();
	const [bomb, setBomb] = useState(false);

	return (
		<>
			{bomb && <Bomb />}
			<Group title="Developer">
				<ValueRow key="build" label="Build" value={__DEV__ ? 'debug' : 'release'} />
				<ValueRow key="reports" label="Error reports" value={describeReporting(Boolean(config?.bugsnagApiKey), settings.errorReportingConsent)} />
				<Collapsible key="crash" title="Crash tests" summary="4">
					<Hint>Each one fails on purpose, to see what the error handling does. In a release build with error reports on, they reach Bugsnag.</Hint>
					<View style={styles.buttons}>
						<Button variant="secondary" label="Error while rendering" onPress={() => setBomb(true)} />
						<Button
							variant="secondary"
							label="Error in a button handler"
							onPress={() => {
								throw new Error('Test: an error in a button handler');
							}}
						/>
						<Button
							variant="secondary"
							label="Error in a timer (after 300 ms)"
							onPress={() => {
								setTimeout(() => {
									throw new Error('Test: an error in a timer');
								}, 300);
							}}
						/>
						<Button variant="secondary" label="Unhandled promise rejection" onPress={() => void Promise.reject(new Error('Test: an unhandled promise rejection'))} />
					</View>
				</Collapsible>
				<Collapsible key="toasts" title="Toasts" summary="4">
					<View style={styles.buttons}>
						{TOASTS.map(([label, status, message]) => <Button key={status} variant="secondary" label={label} onPress={() => toast(message, { status })} />)}
					</View>
				</Collapsible>
				<Collapsible key="icons" title="Icon gallery" summary={String(ICON_NAMES.length)}>
					<View style={styles.grid}>
						{ICON_NAMES.map(name => (
							<View key={name} style={styles.cell}>
								<Icon name={name} size={26} color={colors.text} />
								<Text style={styles.cellName}>{name}</Text>
							</View>
						))}
					</View>
				</Collapsible>
				<Button key="off" variant="ghost" label="Turn developer mode off" onPress={() => update({ developer: false })} />
			</Group>
		</>
	);
};
