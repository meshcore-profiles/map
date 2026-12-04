import { StyleSheet, View } from 'react-native';
import { MAP_LANGUAGES } from '@meshcore-map/core/map-language';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import { APP_VERSION, BUILD } from '../config';
import { useI18n } from '../i18n';
import { LANGUAGE_NAMES, languageOptions } from '../i18n/languages';
import { LocationSettings } from '../location/LocationSettings';
import { useAppConfig } from '../state/AppConfigContext';
import { useSettings } from '../state/SettingsContext';
import { spacing } from '../theme';
import { Button } from '../ui/Button';
import { SegmentedControl, SwitchRow } from '../ui/Choice';
import { Dropdown } from '../ui/Dropdown';
import { Hint } from '../ui/Field';
import { Collapsible, Group, Setting } from '../ui/Section';
import { Sheet } from '../ui/Sheet';
import { openLink } from '../ui/openLink';
import { ApiKeysSection } from './ApiKeysSection';
import { NodeDataSettings } from './NodeDataSettings';

const pad = value => String(value).padStart(2, '0');
const formatBuildTime = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

const styles = StyleSheet.create({
	about: { gap: spacing.sm },
	version: { textAlign: 'center' },
});

export const SettingsSheet = ({ visible, position, onClose, onPickLocation }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const config = useAppConfig();
	const ownKeys = Object.keys(settings.apiKeys).length;
	const toggle = (key, label, description) => <SwitchRow key={key} label={label} description={description} value={settings[key] === true} onValueChange={value => update({ [key]: value })} />;

	return (
		<Sheet visible={visible} title={t('settings:title')} onClose={onClose}>
			<Group title={t('mobile:settings.app')}>
				<Setting key="language" label={t('common:langLabel')}>
					<Dropdown
						options={languageOptions(t('mobile:settings.languageAuto'))}
						value={settings.language}
						onChange={language => update({ language })}
						accessibilityLabel={t('common:langLabel')}
					/>
				</Setting>
				{toggle('haptics', t('mobile:settings.haptics'), t('mobile:settings.hapticsDesc'))}
			</Group>

			<Group title={t('mobile:settings.map')}>
				<Setting key="mapLanguage" label={t('settings:mapLanguageLabel')}>
					<Dropdown
						options={[
							{ value: 'auto', label: t('mobile:settings.mapLanguageAuto') },
							...MAP_LANGUAGES.map(language => ({ value: language, label: LANGUAGE_NAMES[language] ?? t('settings:mapLanguageLocal') })),
						]}
						value={settings.mapLanguage ?? 'auto'}
						onChange={value => update({ mapLanguage: value === 'auto' ? null : value })}
						accessibilityLabel={t('settings:mapLanguageLabel')}
					/>
					<Hint>{t('mobile:settings.mapLanguageDesc')}</Hint>
				</Setting>
				{toggle('rotateTilt', t('mobile:settings.rotateTilt'), t('mobile:settings.rotateTiltDesc'))}
				{toggle('showAddButton', t('settings:showAddButtonLabel'), t('mobile:settings.showAddButtonDesc'))}
				{toggle('showLocationBadge', t('mobile:settings.locationBadge'), t('mobile:settings.locationBadgeDesc'))}
			</Group>

			<Group title={t('mobile:location.title')}>
				<LocationSettings key="location" position={position} onPickOnMap={onPickLocation} />
			</Group>

			<Group title={t('mobile:settings.data')}>
				<NodeDataSettings key="data" />
			</Group>

			<Group title={t('mobile:settings.filtersTools')}>
				{toggle('closeFiltersOnApply', t('settings:closeFiltersLabel'), t('mobile:settings.closeFiltersDesc'))}
				<Setting key="coverage" label={t('settings:coverageStyleLabel')}>
					<SegmentedControl
						value={settings.coverageStyle}
						onChange={coverageStyle => update({ coverageStyle })}
						options={[{ value: 'tiles', label: t('settings:coverageStyleTiles') }, { value: 'lines', label: t('settings:coverageStyleLines') }]}
					/>
					<Hint>{t('mobile:settings.coverageStyleDesc')}</Hint>
				</Setting>
			</Group>

			<Group title={t('mobile:settings.advanced')}>
				<Collapsible key="keys" title={t('settings:apiKeysLabel')} summary={ownKeys ? t('mobile:settings.ownKeys', { count: ownKeys }) : t('mobile:settings.builtInKeys')}>
					<ApiKeysSection />
				</Collapsible>
				{config?.bugsnagApiKey ? toggle('errorReportingConsent', t('mobile:settings.errorReporting'), t('mobile:settings.errorReportingDesc')) : null}
			</Group>

			<View style={styles.about}>
				<Button variant="ghost" icon="github" label={t('common:githubRepoTitle')} onPress={() => openLink(GITHUB_URL)} />
				<Hint style={styles.version}>{t('mobile:settings.version', { version: APP_VERSION })}</Hint>
				{BUILD.time && <Hint style={styles.version}>{t('mobile:settings.build', { time: formatBuildTime(BUILD.time), commit: BUILD.commit ?? '?' })}</Hint>}
			</View>
		</Sheet>
	);
};
