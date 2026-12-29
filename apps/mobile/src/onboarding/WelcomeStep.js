import { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SITES } from '@meshcore-map/core/sites';
import appIcon from '../../Assets/icon.png';
import { Button } from '@mobile/ui/Button';
import { openLink } from '@mobile/ui/openLink';
import { Touchable } from '@mobile/ui/Touchable';
import { apiHeaders } from '../data/http';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { languageOptions } from '../i18n/languages';
import { useSettings } from '../state/SettingsContext';
import { radius, spacing, typography } from '../theme';
import { SegmentedControl } from '../ui/Choice';
import { InfoCard, InfoRow, Surface, translucent } from './parts';
import { StepDescription, StepLayout } from './StepLayout';

const SEFINEK_URL = 'https://sefinek.net';

const getCredits = t => [
	{ name: 'Sefinek', url: SEFINEK_URL, logo: { uri: `${SEFINEK_URL}/images/logo/app-logo-192x192.png`, headers: apiHeaders() }, size: 36 },
	{ name: t('onboarding:welcome.meshCorePoland'), url: SITES.pl.brandUrl, logo: { uri: SITES.pl.mobileLogo, headers: apiHeaders() }, size: 42 },
	{ name: 'MeshCore Profiles', url: SITES.all.brandUrl, logo: { uri: `${SITES.all.brandUrl}/images/logo/app-logo-192x192.png`, headers: apiHeaders() }, size: 56 },
];

const FEATURES = [
	{ id: 'nodes', icon: 'nodes-right' },
	{ id: 'offline', icon: 'download', infoKey: canDownloadAreas ? 'info' : 'nodesOnly' },
	{ id: 'tools', icon: 'wrench' },
];

const styles = StyleSheet.create({
	icon: { width: 72, height: 72, borderRadius: radius.lg, alignSelf: 'center' },
	section: { gap: spacing.xs },
	sectionTitle: { ...typography.body, fontWeight: '700', textAlign: 'center' },
	credits: { flexDirection: 'row', gap: spacing.sm },
	credit: { flexGrow: 1, flexShrink: 1, alignItems: 'center' },
	logo: { height: 56, justifyContent: 'center' },
	name: { ...typography.small, textAlign: 'center' },
});

export const WelcomeStep = ({ progress, nextLabel, onNext }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const credits = useMemo(() => getCredits(t), [t]);

	return (
		<StepLayout
			progress={progress}
			media={<Image source={appIcon} style={styles.icon} accessibilityIgnoresInvertColors />}
			title={t('onboarding:welcome.title')}
			text={t('onboarding:welcome.text')}
			footer={<Button label={nextLabel} onPress={onNext} />}
		>
			<InfoCard>
				{FEATURES.map(({ id, icon, infoKey = 'info' }) => <InfoRow key={id} icon={icon} title={t(`onboarding:welcome.${id}.title`)} info={t(`onboarding:welcome.${id}.${infoKey}`)} />)}
			</InfoCard>
			<Surface>
				<SegmentedControl
					style={translucent}
					value={settings.language}
					onChange={language => update({ language })}
					options={languageOptions(t('mobile:settings.languageAuto'))}
				/>
			</Surface>
			<View style={styles.section}>
				<Text style={styles.sectionTitle} accessibilityRole="header">{t('onboarding:welcome.free')}</Text>
				<StepDescription>{t('onboarding:welcome.warning')}</StepDescription>
			</View>
			<View style={styles.section}>
				<Text style={styles.sectionTitle} accessibilityRole="header">{t('onboarding:welcome.supportedBy')}</Text>
				<View style={styles.credits}>
					{credits.map(({ name, url, logo, size }) => (
						<Touchable key={url} style={styles.credit} accessibilityRole="link" accessibilityLabel={name} onPress={() => openLink(url)}>
							<View style={styles.logo}>
								<Image source={logo} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />
							</View>
							<Text style={styles.name}>{name}</Text>
						</Touchable>
					))}
				</View>
			</View>
		</StepLayout>
	);
};
