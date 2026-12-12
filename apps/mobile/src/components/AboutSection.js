import { useRef, version as reactVersion } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import { APP_VERSION, BUILD, MAPLIBRE_VERSION, SDK_VERSION } from '../config';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { colors, spacing } from '../theme';
import { Button } from '../ui/Button';
import { Touchable } from '../ui/Touchable';
import { haptics } from '../ui/haptics';
import { ValueRow } from '../ui/Layout';
import { openLink } from '../ui/openLink';
import { Collapsible, Group } from '../ui/Section';
import { useToast } from '../ui/Toast';

const styles = StyleSheet.create({
	rows: { gap: spacing.sm },
	link: { color: colors.blue, textDecorationLine: 'underline' },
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
		author: [label('author'), 'Sefinek'],
		version: [label('version'), APP_VERSION],
		main: known([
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

const UNLOCK_TAPS = 7;
const UNLOCK_GAP_MS = 1500;

const VersionRow = ({ label, value }) => {
	const showToast = useToast();
	const { settings, update } = useSettings();
	const taps = useRef({ count: 0, last: 0 });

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
		<Touchable onPress={tap} haptic={null} accessibilityRole="text">
			<ValueRow label={label} value={value} />
		</Touchable>
	);
};

export const AboutSection = ({ onOpenPage }) => {
	const { language, t } = useI18n();
	const showToast = useToast();
	const { author, version, main, details } = useFacts();

	const copy = async () => {
		const lines = [author, version, ...main, ...details].map(([name, value]) => `${name}: ${value}`);
		await Clipboard.setStringAsync(['MeshCore Map', ...lines].join('\n'));
		haptics.success();
		showToast(t('common:clipboard.copied'));
	};

	return (
		<Group title={t('mobile:info.app.title')}>
			<View key="main" style={styles.rows}>
				<ValueRow label={author[0]} value={<Text style={styles.link} accessibilityRole="link" onPress={() => openLink('https://sefinek.net')}>{author[1]}</Text>} />
				<VersionRow label={version[0]} value={version[1]} />
				{rows(main)}
			</View>
			<Collapsible key="details" id="info.details" title={t('mobile:info.app.details')}>
				<View style={styles.rows}>{rows(details)}</View>
				<Button variant="secondary" icon="copy" label={t('mobile:info.app.copy')} onPress={copy} />
			</Collapsible>
			<View key="links" style={styles.rows}>
				<Button variant="secondary" label={t('mobile:info.app.license')} onPress={() => onOpenPage('license')} />
				<Button variant="secondary" label={t('legend:iconLicenses')} onPress={() => onOpenPage('iconLicenses')} />
				<Button variant="secondary" label={t('mobile:info.app.privacyPolicy')} onPress={() => openLink(`https://sefinek.net${language === 'pl' ? '/pl' : ''}${PRIVACY_POLICY_PATH}`)} />
				<Button variant="ghost" icon="github" label={t('common:githubTooltip')} onPress={() => openLink(GITHUB_URL)} />
			</View>
		</Group>
	);
};
