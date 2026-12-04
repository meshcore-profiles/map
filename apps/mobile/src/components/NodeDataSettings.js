import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NODES_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { readCachedInfo } from '../data/nodesRepository';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useSettings } from '../state/SettingsContext';
import { useRegionSwitch } from '../state/useRegionSwitch';
import { colors, spacing } from '../theme';
import { Button } from '../ui/Button';
import { Option } from '../ui/Choice';
import { Hint } from '../ui/Field';
import { SyncProgress } from './SyncProgress';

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
	const { language, t } = useI18n();
	const { settings } = useSettings();
	const { region: shown, nodes, fetchedAt, refresh } = useNodes();
	const status = useNodesStatus();
	const switchRegion = useRegionSwitch();
	const copies = useSavedCopies(fetchedAt, status.phase);
	const syncing = isSyncing(status);
	const failed = status.phase === 'failed' && !status.canceled;

	const formatTime = time => {
		const date = new Date(time);
		const clock = date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });

		return date.toDateString() === new Date().toDateString() ? t('mobile:nodeData.today', { time: clock }) : `${date.toLocaleDateString(language)}, ${clock}`;
	};

	const describe = region => {
		const copy = copies[region];
		if (!copy) return t(region === 'all' ? 'mobile:nodeData.missingAll' : 'mobile:nodeData.missing');

		// The shown set is known from memory, which also covers a copy saved before the count was.
		const count = region === shown ? nodes.length : copy.count;
		const parts = [count === null ? null : t('mobile:nodeData.count', { count: count.toLocaleString(language) }), t('mobile:nodeData.downloaded', { time: formatTime(copy.fetchedAt) })];

		return parts.filter(Boolean).join(' · ');
	};

	return (
		<View style={styles.root}>
			{REGIONS.map(region => (
				<Fragment key={region}>
					<Option label={t(`mobile:nodeData.${region}`)} info={describe(region)} selected={settings.region === region} onPress={() => switchRegion(region)} />
					{syncing && status.region === region && <SyncProgress arrowLeft={spacing.lg} />}
				</Fragment>
			))}
			{failed && <Hint style={styles.warning}>{t(status.switching ? 'mobile:loading.switchFailed' : nodes.length ? 'mobile:offline.usingCache' : 'mobile:loading.failed')}</Hint>}
			{!syncing && <Button variant="secondary" label={t('mobile:nodeData.refresh')} onPress={refresh} />}
			<Hint>{t('mobile:nodeData.auto', { minutes: NODES_MAX_AGE_MS[settings.region] / MINUTE_MS })}</Hint>
		</View>
	);
};
