import { version as reactVersion } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { APP_VERSION, BUILD, MAPLIBRE_VERSION, SDK_VERSION } from '../config';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { Button } from '../ui/Button';
import { haptics } from '../ui/haptics';
import { ValueRow } from '../ui/Layout';
import { Collapsible, Group } from '../ui/Section';
import { useToast } from '../ui/Toast';

const styles = StyleSheet.create({
	rows: { gap: spacing.sm },
});

const pad = value => String(value).padStart(2, '0');
const formatBuildTime = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

// Some makers report their name in lower case.
const capitalize = text => text && text.charAt(0).toUpperCase() + text.slice(1);

const system = () => Platform.OS === 'android'
	? [['Android', `${Platform.constants.Release} (API ${Platform.Version})`], ['device', [capitalize(Platform.constants.Manufacturer), Platform.constants.Model].filter(Boolean).join(' ')]]
	: [['iOS', String(Platform.Version)]];

const reactNative = () => {
	const { major, minor, patch } = Platform.constants.reactNativeVersion;

	return `${major}.${minor}.${patch}`;
};

const hermes = () => globalThis.HermesInternal?.getRuntimeProperties?.()['OSS Release Version'] ?? null;

// What the app is built of and runs on, as [label, value] pairs; one without a value is left out. Names of products are not translated.
const useFacts = () => {
	const { t } = useI18n();
	const label = key => t(`mobile:settings.about.${key}`);

	return {
		main: [
			[label('version'), APP_VERSION],
			[label('built'), BUILD.time && formatBuildTime(BUILD.time)],
			[label('commit'), BUILD.commit],
		],
		details: [
			[label('buildType'), label(__DEV__ ? 'debug' : 'release')],
			...system().map(([name, value]) => [name === 'device' ? label('device') : name, value]),
			['Expo SDK', SDK_VERSION],
			['React Native', reactNative()],
			['React', reactVersion],
			['Hermes', hermes()],
			['MapLibre React Native', MAPLIBRE_VERSION],
		],
	};
};

const rows = facts => facts.filter(([, value]) => value).map(([name, value]) => <ValueRow key={name} label={name} value={value} />);

// For the settings: the version and the build in view, the rest folded away. All of it can be copied into a report of a problem.
export const AboutSection = () => {
	const { t } = useI18n();
	const showToast = useToast();
	const { main, details } = useFacts();

	const copy = async () => {
		const lines = [...main, ...details].filter(([, value]) => value).map(([name, value]) => `${name}: ${value}`);
		await Clipboard.setStringAsync(['MeshCore Map', ...lines].join('\n'));
		haptics.success();
		showToast(t('common:copiedToClipboard'));
	};

	return (
		<Group title={t('mobile:settings.about.app')}>
			<View key="main" style={styles.rows}>{rows(main)}</View>
			<Collapsible key="details" title={t('mobile:settings.about.details')}>
				<View style={styles.rows}>{rows(details)}</View>
				<Button variant="secondary" icon="copy" label={t('mobile:settings.about.copy')} onPress={copy} />
			</Collapsible>
		</Group>
	);
};
