import { version as reactVersion } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import { APP_VERSION, BUILD, MAPLIBRE_VERSION, SDK_VERSION } from '../config';
import { useI18n } from '../i18n';
import { useAppConfig } from '../state/AppConfigContext';
import { colors, spacing } from '../theme';
import { Button } from '../ui/Button';
import { ValueRow } from '../ui/Layout';
import { openLink } from '../ui/openLink';
import { Collapsible, Group } from '../ui/Section';
import { TextLink } from '../ui/TextLink';
import { useToast } from '../ui/Toast';

const styles = StyleSheet.create({
	rows: { gap: spacing.sm },
	groups: { gap: spacing.lg },
});

const pad = value => String(value).padStart(2, '0');
const formatBuildTime = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

// Some makers report their name in lower case.
const capitalize = text => text && text.charAt(0).toUpperCase() + text.slice(1);

// None of these change while the app runs, so they are read once.
const BUILT = BUILD.time ? formatBuildTime(BUILD.time) : null;

const SYSTEM = Platform.OS === 'android'
	? [['device', [capitalize(Platform.constants.Manufacturer), Platform.constants.Model].filter(Boolean).join(' ')], ['Android', `${Platform.constants.Release} (API ${Platform.Version})`]]
	: [['iOS', String(Platform.Version)]];

const REACT_NATIVE = (({ major, minor, patch }) => `${major}.${minor}.${patch}`)(Platform.constants.reactNativeVersion);

const HERMES = globalThis.HermesInternal?.getRuntimeProperties?.()['OSS Release Version'] ?? null;
const PRIVACY_POLICY_PATH = '/projects/meshcore/map/mobile-app/privacy-policy';
const AUTHOR_NAME = 'Sefinek';
const AUTHOR_EMAIL = 'contact@sefinek.net';

const known = facts => facts.filter(([, value]) => value);

// [label, value] pairs. Names of products are not translated.
const useFacts = () => {
	const { t } = useI18n();
	const serverVersion = useAppConfig()?.version;
	const label = key => t(`mobile:info.app.${key}`);

	return {
		author: [label('author'), `${AUTHOR_NAME} (${AUTHOR_EMAIL})`],
		versions: known([
			[label('version'), APP_VERSION],
			[label('serverVersion'), serverVersion],
		]),
		details: [
			known([
				[label('buildType'), label(__DEV__ ? 'debug' : 'release')],
				[label('built'), BUILT],
				[label('commit'), BUILD.commit],
			]),
			SYSTEM.map(([name, value]) => [name === 'device' ? label('device') : name, value]),
			known([
				['Expo SDK', SDK_VERSION],
				['React Native', REACT_NATIVE],
				['React', reactVersion],
				['Hermes', HERMES],
				['MapLibre React Native', MAPLIBRE_VERSION],
			]),
		],
	};
};

const rows = facts => facts.map(([name, value]) => <ValueRow key={name} label={name} value={value} />);

export const AboutSection = ({ onOpenPage }) => {
	const { language, t } = useI18n();
	const showToast = useToast();
	const { author, versions, details } = useFacts();

	const copy = async () => {
		const lines = [author, ...versions, ...details.flat()].map(([name, value]) => `${name}: ${value}`);
		await Clipboard.setStringAsync(['MeshCore Map', ...lines].join('\n'));
		showToast(t('common:clipboard.copied'));
	};

	return (
		<Group title={t('mobile:info.app.title')}>
			<View key="main" style={styles.rows}>
				<ValueRow label={author[0]} value={(
					<>
						<TextLink url="https://sefinek.net" color={colors.blue}>{AUTHOR_NAME}</TextLink>
						{' ('}<TextLink url={`mailto:${AUTHOR_EMAIL}`} color={colors.blue}>{AUTHOR_EMAIL}</TextLink>{')'}
					</>
				)} />
				{rows(versions)}
			</View>
			<Collapsible key="details" id="info.details" title={t('mobile:info.app.details')}>
				<View style={styles.groups}>
					{details.map(group => <View key={group[0][0]} style={styles.rows}>{rows(group)}</View>)}
				</View>
				<Button variant="secondary" icon="copy" label={t('mobile:info.app.copy')} onPress={copy} />
			</Collapsible>
			<View key="links" style={styles.rows}>
				<Button variant="secondary" label={t('mobile:info.app.license')} onPress={() => onOpenPage('license')} />
				<Button variant="secondary" label={t('legend:iconLicenses')} onPress={() => onOpenPage('iconLicenses')} />
				<Button variant="secondary" label={t('mobile:info.app.privacyPolicy')} onPress={() => openLink(`https://sefinek.net${language === 'pl' ? '/pl' : ''}${PRIVACY_POLICY_PATH}`)} />
				<Button variant="ghost" icon="github" label={t('mobile:info.app.sourceCode')} onPress={() => openLink(GITHUB_URL)} />
			</View>
		</Group>
	);
};
