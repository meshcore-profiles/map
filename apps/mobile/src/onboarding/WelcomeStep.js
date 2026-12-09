import { Image, StyleSheet } from 'react-native';
import { useI18n } from '../i18n';
import { languageOptions } from '../i18n/languages';
import { useSettings } from '../state/SettingsContext';
import { radius } from '../theme';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { InfoCard, InfoRow, Surface, translucent } from './parts';
import { StepLayout } from './StepLayout';

const APP_ICON = require('../../assets/icon.png');
const FEATURES = [
	{ id: 'nodes', icon: 'nodes-right' },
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
			title={t('onboarding:welcome.title')}
			text={t('onboarding:welcome.text')}
			footer={<Button label={t('onboarding:welcome.start')} onPress={onNext} />}
		>
			<InfoCard>
				{FEATURES.map(({ id, icon }) => <InfoRow key={id} icon={icon} title={t(`onboarding:welcome.${id}.title`)} info={t(`onboarding:welcome.${id}.info`)} />)}
			</InfoCard>
			<Surface>
				<SegmentedControl
					style={translucent}
					value={settings.language}
					onChange={language => update({ language })}
					options={languageOptions(t('mobile:settings.languageAuto'))}
				/>
			</Surface>
		</StepLayout>
	);
};
