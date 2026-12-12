import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppConfig } from '../state/AppConfigContext';
import { useSettings } from '../state/SettingsContext';
import { colors, control, MIN_TOUCH, spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { ICONS } from '../ui/iconData';
import { ValueRow } from '../ui/Layout';
import { STATUSES } from '../ui/Notice';
import { Collapsible, Group } from '../ui/Section';
import { useToast } from '../ui/Toast';
import { Touchable } from '../ui/Touchable';

const styles = StyleSheet.create({
	block: { gap: spacing.sm },
	title: typography.label,
	tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	tile: { ...control, flexDirection: 'row', flexGrow: 1, flexBasis: '30%', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH, paddingHorizontal: spacing.md, backgroundColor: colors.chip },
	wide: { flexBasis: '45%' },
	tileLabel: { ...typography.small, color: colors.text, flexShrink: 1 },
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

// No vibration of its own, so it does not cut off the one being tried.
const Tile = ({ icon, color, label, wide, onPress }) => (
	<Touchable style={[styles.tile, wide && styles.wide]} haptic={null} onPress={onPress}>
		{icon && <Icon name={icon} size={20} color={color} />}
		<Text style={styles.tileLabel}>{label}</Text>
	</Touchable>
);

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
					<View style={styles.tiles}>
						<Tile wide icon="warning" color={colors.amber} label="Render" onPress={() => setBomb(true)} />
						{CRASH_TESTS.map(([label, onPress]) => <Tile key={label} wide icon="warning" color={colors.amber} label={label} onPress={onPress} />)}
					</View>
				</View>
				<View key="toasts" style={styles.block}>
					<Text style={styles.title}>Toasts</Text>
					<View style={styles.tiles}>
						{TOASTS.map(([label, status, message]) => <Tile key={status} wide icon={STATUSES[status].icon} color={STATUSES[status].color} label={label} onPress={() => toast(message, { status })} />)}
					</View>
				</View>
				<View key="vibrations" style={styles.block}>
					<Text style={styles.title}>Vibrations</Text>
					<View style={styles.tiles}>
						{Object.entries(haptics).map(([name, play]) => <Tile key={name} label={name} onPress={play} />)}
					</View>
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
