import { version as reactVersion } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { APP_VERSION, BUILD, MAPLIBRE_VERSION, SDK_VERSION } from '../config';
import { useI18n } from '../i18n';
import { spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { haptics } from '../ui/haptics';
import { ValueRow } from '../ui/Layout';
import { openLink } from '../ui/openLink';
import { Collapsible, Group } from '../ui/Section';
import { useToast } from '../ui/Toast';

const styles = StyleSheet.create({
	rows: { gap: spacing.sm },
	footer: { alignItems: 'center', gap: 2, paddingVertical: spacing.sm },
	footerVersion: typography.secondary,
	footerBuild: typography.caption,
});

const pad = value => String(value).padStart(2, '0');
const formatBuildTime = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

// Some makers report their name in lower case.
const capitalize = text => text && text.charAt(0).toUpperCase() + text.slice(1);

// None of these change while the app runs, so they are read once.
const BUILT = BUILD.time ? formatBuildTime(BUILD.time) : null;

const SYSTEM = Platform.OS === 'android'
	? [['Android', `${Platform.constants.Release} (API ${Platform.Version})`], ['device', [capitalize(Platform.constants.Manufacturer), Platform.constants.Model].filter(Boolean).join(' ')]]
	: [['iOS', String(Platform.Version)]];

const REACT_NATIVE = (({ major, minor, patch }) => `${major}.${minor}.${patch}`)(Platform.constants.reactNativeVersion);

const HERMES = globalThis.HermesInternal?.getRuntimeProperties?.()['OSS Release Version'] ?? null;
const PRIVACY_POLICY_PATH = '/projects/meshcore/map/mobile-app/privacy-policy';

const known = facts => facts.filter(([, value]) => value);

// What the app is built of and runs on, as [label, value] pairs; one without a value is left out. Names of products are not translated.
const useFacts = () => {
	const { t } = useI18n();
	const label = key => t(`mobile:info.app.${key}`);

	return {
		main: known([
			[label('version'), APP_VERSION],
			[label('built'), BUILT],
			[label('commit'), BUILD.commit],
		]),
		details: known([
			[label('buildType'), label(__DEV__ ? 'debug' : 'release')],
			...SYSTEM.map(([name, value]) => [name === 'device' ? label('device') : name, value]),
			['Expo SDK', SDK_VERSION],
			['React Native', REACT_NATIVE],
			['React', reactVersion],
			['Hermes', HERMES],
			['MapLibre React Native', MAPLIBRE_VERSION],
		]),
	};
};

const rows = facts => facts.map(([name, value]) => <ValueRow key={name} label={name} value={value} />);

// For the information sheet: the version and the build in view, the rest folded away. All of it can be copied into a report of a problem.
export const AboutSection = () => {
	const { language, t } = useI18n();
	const showToast = useToast();
	const { main, details } = useFacts();

	const copy = async () => {
		const lines = [...main, ...details].map(([name, value]) => `${name}: ${value}`);
		await Clipboard.setStringAsync(['MeshCore Map', ...lines].join('\n'));
		haptics.success();
		showToast(t('common:clipboard.copied'));
	};

	return (
		<Group title={t('mobile:info.app.title')}>
			<View key="main" style={styles.rows}>{rows(main)}</View>
			<Collapsible key="details" title={t('mobile:info.app.details')}>
				<View style={styles.rows}>{rows(details)}</View>
				<Button variant="secondary" icon="copy" label={t('mobile:info.app.copy')} onPress={copy} />
			</Collapsible>
			<Button key="privacy" variant="secondary" label={t('mobile:info.app.privacyPolicy')} onPress={() => openLink(`https://sefinek.net${language === 'pl' ? '/pl' : ''}${PRIVACY_POLICY_PATH}`)} />
		</Group>
	);
};

// The last lines of the settings: the version, and below it when and from which commit the app was built.
export const VersionFooter = () => {
	const { t } = useI18n();
	const build = [BUILT, BUILD.commit].filter(Boolean).join(' · ');

	return (
		<View style={styles.footer} accessible>
			<Text style={styles.footerVersion}>{`${t('mobile:info.app.version')} ${APP_VERSION}`}</Text>
			{build ? <Text style={styles.footerBuild}>{build}</Text> : null}
		</View>
	);
};
