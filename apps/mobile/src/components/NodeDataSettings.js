import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NODES_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { readCachedInfo } from '../data/nodesRepository';
import { refreshRadioPresets, useRadioPresetsState } from '../data/radioPresets';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useSettings } from '../state/SettingsContext';
import { useRegionChoice } from '../state/useRegionChoice';
import { useRegionSwitch } from '../state/useRegionSwitch';
import { colors, spacing } from '../theme';
import { Button } from '../ui/Button';
import { Option } from '../ui/Choice';
import { Hint } from '../ui/Field';
import { Setting } from '../ui/Section';

const MINUTE_MS = 60 * 1000;
const REGIONS = ['pl', 'all'];

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
	warning: { color: colors.amber },
});

// What is saved of each region, read again whenever a synchronization moves on.
const useSavedCopies = (fetchedAt, phase) => {
	const [copies, setCopies] = useState({});

	useEffect(() => {
		let canceled = false;
		Promise.all(REGIONS.map(async region => [region, await readCachedInfo(region)]))
			.then(entries => !canceled && setCopies(Object.fromEntries(entries)))
			.catch(err => console.warn('Saved node sets unknown:', err.message));

		return () => {
			canceled = true;
		};
	}, [fetchedAt, phase]);

	return copies;
};

// The two node sets, each saved on its own: what is in them, and which one the map shows. A failure is told here, next to the button
// that tries again.
export const NodeDataSettings = () => {
	const { formatDate, formatNumber, formatTime, t } = useI18n();
	const { settings } = useSettings();
	const { region: shown, nodes, fetchedAt, refresh, sync } = useNodes();
	const status = useNodesStatus();
	const switchRegion = useRegionSwitch();
	const regionChoice = useRegionChoice();
	const copies = useSavedCopies(fetchedAt, status.phase);
	const radio = useRadioPresetsState();
	const syncing = isSyncing(status);
	const failed = status.phase === 'failed' && !status.canceled;

	const formatDownload = time => {
		const date = new Date(time);
		const clock = formatTime(date);

		return date.toDateString() === new Date().toDateString() ? t('mobile:nodeData.today', { time: clock }) : `${formatDate(date)}, ${clock}`;
	};

	const describe = region => {
		const copy = copies[region];
		if (!copy) return t(region === 'all' ? 'mobile:nodeData.missingAll' : 'mobile:nodeData.missing');

		// The shown set is known from memory, which also covers a copy saved before the count was.
		const count = region === shown ? nodes.length : copy.count;
		const parts = [count === null ? null : t('mobile:nodeData.count', { count: formatNumber(count) }), t('mobile:nodeData.downloaded', { time: formatDownload(copy.fetchedAt) })];

		return parts.filter(Boolean).join(' · ');
	};

	const describePresets = () => {
		const count = radio.presets?.length;
		if (!count) return t(radio.syncing ? 'mobile:presets.downloading' : 'mobile:presets.missing');

		const parts = [t('mobile:presets.count', { count: formatNumber(count) }), radio.fetchedAt === null ? null : t('mobile:nodeData.downloaded', { time: formatDownload(radio.fetchedAt) })];

		return parts.filter(Boolean).join(' · ');
	};

	const refreshAll = () => {
		void refresh();
		void refreshRadioPresets();
	};

	return (
		<View style={styles.root}>
			{regionChoice
				? REGIONS.map(region => <Option key={region} label={t(`mobile:nodeData.${region}`)} info={describe(region)} selected={settings.region === region} onPress={() => switchRegion(region)} />)
				: <Hint>{describe('all')}</Hint>}
			{failed && <Hint style={styles.warning}>{t(status.switching ? 'mobile:loading.switchFailed' : nodes.length ? 'mobile:loading.usingCache' : 'mobile:loading.failed')}</Hint>}
			{status.phase === 'downloading'
				? <Button variant="ghost" label={t(status.update ? 'mobile:nodeData.cancelUpdate' : 'mobile:nodeData.cancel')} onPress={sync.cancel} />
				: <Button variant="secondary" label={t('mobile:nodeData.refresh')} disabled={syncing} onPress={refreshAll} />}
			<Hint>{t('mobile:nodeData.auto', { minutes: NODES_MAX_AGE_MS[settings.region] / MINUTE_MS })}</Hint>
			<Setting label={t('mobile:presets.title')}>
				<Hint>{describePresets()}</Hint>
				<Hint>{t('mobile:presets.auto')}</Hint>
			</Setting>
		</View>
	);
};
