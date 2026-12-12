import { version as reactVersion } from 'react';
import { useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import { APP_LICENSE, APP_VERSION, BUILD, ICON_LICENSES, MAPLIBRE_VERSION, SDK_VERSION } from '../config';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { Touchable } from '../ui/Touchable';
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

// [label, value] pairs. Names of products are not translated.
const useFacts = () => {
	const { t } = useI18n();
	const label = key => t(`mobile:info.app.${key}`);

	return {
		main: known([
			[label('author'), 'Sefinek'],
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
			<Button key="github" variant="ghost" icon="github" label={t('common:githubTooltip')} onPress={() => openLink(GITHUB_URL)} />
			<Collapsible key="license" title={t('mobile:info.app.license')}>
				<Text selectable style={typography.body}>{APP_LICENSE}</Text>
			</Collapsible>
			<Collapsible key="iconLicenses" title={t('legend:iconLicenses')}>
				<Text selectable style={typography.body}>{ICON_LICENSES}</Text>
			</Collapsible>
			<Button key="privacy" variant="secondary" label={t('mobile:info.app.privacyPolicy')} onPress={() => openLink(`https://sefinek.net${language === 'pl' ? '/pl' : ''}${PRIVACY_POLICY_PATH}`)} />
		</Group>
	);
};

const UNLOCK_TAPS = 7;
const UNLOCK_GAP_MS = 1500;

export const VersionFooter = () => {
	const { t } = useI18n();
	const showToast = useToast();
	const { settings, update } = useSettings();
	const taps = useRef({ count: 0, last: 0 });
	const build = [BUILT, BUILD.commit].filter(Boolean).join(' · ');

	const tap = () => {
		const now = Date.now();
		taps.current = { count: now - taps.current.last > UNLOCK_GAP_MS ? 1 : taps.current.count + 1, last: now };
		if (taps.current.count < UNLOCK_TAPS) return;

		taps.current = { count: 0, last: 0 };
		if (settings.developer) {
			showToast('Developer mode is already on', { status: 'info' });
			return;
		}
		update({ developer: true });
		haptics.success();
		showToast('Developer mode is on', { status: 'info' });
	};

	return (
		<Touchable style={styles.footer} onPress={tap} haptic={null} accessibilityRole="text">
			<Text style={styles.footerVersion}>{`${t('mobile:info.app.version')} ${APP_VERSION}`}</Text>
			{build ? <Text style={styles.footerBuild}>{build}</Text> : null}
		</Touchable>
	);
};
