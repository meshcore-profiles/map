import { StyleSheet, Text } from 'react-native';
import { ELEVATION_SOURCES } from '@meshcore-map/core/elevation-providers';
import { MAP_LANGUAGES } from '@meshcore-map/core/map-language';
import { NODES_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import Constants from 'expo-constants';
import { BUILD } from '../config';
import { useI18n } from '../i18n';
import { ApiKeysSection } from './ApiKeysSection';
import { useAppConfig } from '../state/AppConfigContext';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useSettings } from '../state/SettingsContext';
import { useRegionSwitch } from '../state/useRegionSwitch';
import { Button } from '../ui/Button';
import { SegmentedControl, SwitchRow } from '../ui/Choice';
import { Dropdown } from '../ui/Dropdown';
import { Hint, Label } from '../ui/Field';
import { Divider, Section } from '../ui/Section';
import { Sheet } from '../ui/Sheet';
import { openLink } from '../ui/openLink';
import { typography } from '../theme';

// Languages are listed under their own names.
const LANGUAGE_NAMES = { pl: 'Polski', en: 'English' };

const HOUR_MS = 60 * 60 * 1000;

const pad = value => String(value).padStart(2, '0');
const formatBuildTime = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

const styles = StyleSheet.create({
	value: typography.body,
	version: { textAlign: 'center' },
});

export const SettingsSheet = ({ visible, onClose }) => {
	const { t } = useI18n();
	const { settings, update } = useSettings();
	const { nodes, fetchedAt, refresh } = useNodes();
	const { phase } = useNodesStatus();
	const switchRegion = useRegionSwitch();
	const config = useAppConfig();
	const elevation = ELEVATION_SOURCES.find(source => source.id === settings.elevationSource);

	return (
		<Sheet visible={visible} title={t('settings:title')} onClose={onClose}>
			<Section title={t('mobile:region.title')}>
				<SegmentedControl
					value={settings.region}
					onChange={switchRegion}
					options={[{ value: 'pl', label: t('map:polandOnlyLabel') }, { value: 'all', label: t('map:allNodesLabel') }]}
				/>
				<Hint>{t('mobile:region.desc')}</Hint>
			</Section>

			<Section>
				<SwitchRow label={t('mobile:settings.rotateTilt')} description={t('mobile:settings.rotateTiltDesc')} value={settings.rotateTilt} onValueChange={rotateTilt => update({ rotateTilt })} />
				<SwitchRow label={t('mobile:settings.haptics')} description={t('mobile:settings.hapticsDesc')} value={settings.haptics} onValueChange={haptics => update({ haptics })} />
				<SwitchRow label={t('settings:showAddButtonLabel')} description={t('settings:showAddButtonDesc')} value={settings.showAddButton} onValueChange={showAddButton => update({ showAddButton })} />
				<SwitchRow label={t('settings:closeFiltersLabel')} description={t('settings:closeFiltersDesc')} value={settings.closeFiltersOnApply} onValueChange={closeFiltersOnApply => update({ closeFiltersOnApply })} />
			</Section>

			<Divider />
			<Section title={t('common:langLabel')}>
				<SegmentedControl
					value={settings.language}
					onChange={language => update({ language })}
					options={[{ value: 'auto', label: t('mobile:settings.languageAuto') }, ...Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }))]}
				/>
			</Section>

			<Divider />
			<Section title={t('settings:mapLanguageLabel')}>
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
			</Section>

			<Divider />
			<Section title={t('settings:tabTools')}>
				<Label>{t('settings:elevationSourceLabel')}</Label>
				<Dropdown
					options={ELEVATION_SOURCES.map(source => ({ value: source.id, label: t(source.labelKey) }))}
					value={settings.elevationSource}
					onChange={elevationSource => update({ elevationSource })}
					accessibilityLabel={t('settings:elevationSourceLabel')}
				/>
				<Hint>{t(elevation.descriptionKey)}</Hint>
				<Label>{t('settings:coverageStyleLabel')}</Label>
				<SegmentedControl
					value={settings.coverageStyle}
					onChange={coverageStyle => update({ coverageStyle })}
					options={[{ value: 'tiles', label: t('settings:coverageStyleTiles') }, { value: 'lines', label: t('settings:coverageStyleLines') }]}
				/>
				<Hint>{t('settings:coverageStyleDesc')}</Hint>
			</Section>

			<Divider />
			<ApiKeysSection />

			<Divider />
			<Section title={t('mobile:settings.data')}>
				<Text style={styles.value}>{fetchedAt ? t('mobile:settings.updated', { time: new Date(fetchedAt).toLocaleString() }) : t('mobile:settings.neverUpdated')}</Text>
				{nodes.length > 0 && <Hint>{t('mobile:settings.nodesCount', { count: nodes.length.toLocaleString() })}</Hint>}
				<Hint>{t('mobile:settings.dataDesc', { pl: NODES_MAX_AGE_MS.pl / HOUR_MS, all: NODES_MAX_AGE_MS.all / HOUR_MS })}</Hint>
				<Button variant="secondary" label={t('mobile:settings.refresh')} disabled={phase === 'downloading' || phase === 'loading'} onPress={() => refresh({ force: true })} />
			</Section>

			{config?.bugsnagApiKey && (
				<>
					<Divider />
					<Section>
						<SwitchRow label={t('mobile:settings.errorReporting')} description={t('mobile:settings.errorReportingDesc')} value={settings.errorReporting} onValueChange={errorReporting => update({ errorReporting })} />
					</Section>
				</>
			)}

			<Divider />
			<Button variant="secondary" icon="github" label={t('common:githubRepoTitle')} onPress={() => openLink(GITHUB_URL)} />
			<Hint style={styles.version}>{t('mobile:settings.version', { version: Constants.expoConfig?.version ?? '' })}</Hint>
			{BUILD.time && <Hint style={styles.version}>{t('mobile:settings.build', { time: formatBuildTime(BUILD.time), commit: BUILD.commit ?? '?' })}</Hint>}
		</Sheet>
	);
};
