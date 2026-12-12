import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppConfig } from '../state/AppConfigContext';
import { useSettings } from '../state/SettingsContext';
import { colors, spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { ICONS } from '../ui/iconData';
import { ActionRow, ValueRow } from '../ui/Layout';
import { Collapsible, Group } from '../ui/Section';
import { useToast } from '../ui/Toast';

const styles = StyleSheet.create({
	block: { gap: spacing.sm },
	title: typography.label,
	grid: { flexDirection: 'row', flexWrap: 'wrap' },
	cell: { width: '25%', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: 2 },
	cellName: { ...typography.caption, fontSize: 10, textAlign: 'center' },
});

const ICON_NAMES = Object.keys(ICONS);
const TOASTS = [['Success', 'success', 'The node list was saved.'], ['Info', 'info', 'The map style changed.'], ['Warning', 'warning', 'No connection. The kept data is used.'], ['Error', 'error', 'The area could not be downloaded.']];

const Bomb = () => {
	throw new Error('Test: an error while rendering');
};

// Reports leave the phone only from a release build, with the user's consent and the server's key.
const describeReporting = (hasKey, consent) => {
	if (__DEV__) return ['off', 'A development build never sends reports.'];
	if (!hasKey) return ['off', 'The server gave no key.'];
	return consent === true ? ['on', 'Test crashes reach Bugsnag.'] : ['off', 'No consent was given.'];
};

const crash = message => {
	throw new Error(message);
};

const CRASH_TESTS = [
	['Button', () => crash('Test: an error in a button handler')],
	['Timer (300 ms)', () => setTimeout(() => crash('Test: an error in a timer'), 300)],
	['Promise', () => void Promise.reject(new Error('Test: an unhandled promise rejection'))],
];

const ButtonGrid = ({ buttons }) => [0, 2].map(start => (
	<ActionRow key={start}>
		{buttons.slice(start, start + 2).map(button => <Button key={button.label} grow variant="secondary" {...button} />)}
	</ActionRow>
));

// Plain English on purpose: not for users.
export const DeveloperSection = () => {
	const { settings, update } = useSettings();
	const config = useAppConfig();
	const toast = useToast();
	const [bomb, setBomb] = useState(false);
	const [reports, reason] = describeReporting(Boolean(config?.bugsnagApiKey), settings.errorReportingConsent);

	return (
		<>
			{bomb && <Bomb />}
			<Group title="Developer">
				<View key="status" style={styles.block}>
					<ValueRow label="Build" value={__DEV__ ? 'debug' : 'release'} />
					<ValueRow label="Error reports" value={reports} />
					<Hint>{reason}</Hint>
				</View>
				<View key="crash" style={styles.block}>
					<Text style={styles.title}>Crash tests</Text>
					<ButtonGrid buttons={[{ label: 'Render', onPress: () => setBomb(true) }, ...CRASH_TESTS.map(([label, onPress]) => ({ label, onPress }))]} />
				</View>
				<View key="toasts" style={styles.block}>
					<Text style={styles.title}>Toasts</Text>
					<ButtonGrid buttons={TOASTS.map(([label, status, message]) => ({ label, onPress: () => toast(message, { status }) }))} />
				</View>
				<Collapsible key="icons" id="developer.icons" title="Icon gallery" summary={String(ICON_NAMES.length)}>
					<View style={styles.grid}>
						{ICON_NAMES.map(name => (
							<View key={name} style={styles.cell}>
								<Icon name={name} size={26} color={colors.text} />
								<Text style={styles.cellName}>{name}</Text>
							</View>
						))}
					</View>
				</Collapsible>
			</Group>
			<Button variant="ghost" label="Turn developer mode off" onPress={() => update({ developer: false })} />
		</>
	);
};
