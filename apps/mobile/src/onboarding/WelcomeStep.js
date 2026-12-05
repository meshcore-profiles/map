import { Image, StyleSheet } from 'react-native';
import { useI18n } from '../i18n';
import { languageOptions } from '../i18n/languages';
import { useSettings } from '../state/SettingsContext';
import { radius } from '../theme';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { clear, InfoCard, InfoRow, Surface } from './parts';
import { StepLayout } from './StepLayout';

const APP_ICON = require('../../assets/icon.png');
const FEATURES = [
	{ id: 'nodes', icon: 'globe' },
	{ id: 'offline', icon: 'download' },
	{ id: 'tools', icon: 'wrench' },
];

const styles = StyleSheet.create({
	icon: { width: 72, height: 72, borderRadius: radius.lg, alignSelf: 'center' },
});

export const WelcomeStep = ({ progress, onNext }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();

	return (
		<StepLayout
			progress={progress}
			media={<Image source={APP_ICON} style={styles.icon} accessibilityIgnoresInvertColors />}
			title={t('mobile:onboarding.welcome.title')}
			text={t('mobile:onboarding.welcome.text')}
			footer={<Button label={t('mobile:onboarding.welcome.start')} onPress={onNext} />}
		>
			<InfoCard>
				{FEATURES.map(({ id, icon }) => <InfoRow key={id} icon={icon} title={t(`mobile:onboarding.welcome.${id}.title`)} info={t(`mobile:onboarding.welcome.${id}.info`)} />)}
			</InfoCard>
			<Surface>
				<SegmentedControl
					style={clear}
					value={settings.language}
					onChange={language => update({ language })}
					options={languageOptions(t('mobile:settings.languageAuto'))}
				/>
			</Surface>
		</StepLayout>
	);
};
