import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { CLUSTER_TIERS } from '@meshcore-map/core/clusters';
import { NODE_TYPE_COLORS } from '@meshcore-map/core/colors';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { NODE_STATUSES, NODE_TYPE_KEYS, NODE_TYPES, STATUS_AGE_DAYS } from '@meshcore-map/core/nodes';
import { NODES_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { isSyncing } from '@meshcore-map/core/nodes-sync';
import { GITHUB_URL } from '@meshcore-map/core/sites';
import { useRadioPresetsState } from '../data/radioPresets';
import { useI18n } from '../i18n';
import { useDownloadTime } from '../i18n/useDownloadTime';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useOfflineAreas } from '../state/OfflineAreasContext';
import { useTheme } from '../state/ThemeContext';
import { card, colors, NODE_TYPE_ICONS, radius, spacing, tint, typography } from '../theme';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { ValueRow } from '../ui/Layout';
import { Group, Section } from '../ui/Section';
import { Sheet } from '../ui/Sheet';
import { openLink } from '../ui/openLink';
import { AboutSection } from './AboutSection';
import { Changelog } from './Changelog';
import { NODE_IMAGES } from './nodeImages';

const MINUTE_MS = 60 * 1000;
const SYMBOL_BOX = 36;
const MARKER_SIZE = 30;
const CLUSTER = CLUSTER_TIERS[0];
const AGES = {
	recent: { to: STATUS_AGE_DAYS.stale },
	stale: { from: STATUS_AGE_DAYS.stale, to: STATUS_AGE_DAYS.old },
	old: { from: STATUS_AGE_DAYS.old, to: STATUS_AGE_DAYS.extinct },
	extinct: { from: STATUS_AGE_DAYS.extinct },
};

const styles = StyleSheet.create({
	types: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	type: { ...card, flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	typeIcon: { width: SYMBOL_BOX, height: SYMBOL_BOX, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
	symbol: { width: SYMBOL_BOX, height: SYMBOL_BOX, alignItems: 'center', justifyContent: 'center' },
	marker: { width: MARKER_SIZE, height: MARKER_SIZE },
	cluster: { width: CLUSTER.size, height: CLUSTER.size, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
	clusterCount: { color: colors.onAccent, fontSize: CLUSTER.fontSize, fontWeight: '700' },
	halo: { width: 30, height: 30, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
	dot: { width: 18, height: 18, borderRadius: radius.full, borderWidth: 3, borderColor: colors.onAccent },
	text: { flex: 1 },
	title: typography.label,
	info: typography.caption,
	actions: { gap: spacing.sm },
});

const Row = ({ symbol, title, info }) => (
	<View style={styles.row} accessible>
		<View style={styles.symbol}>{symbol}</View>
		<View style={styles.text}>
			<Text style={styles.title}>{title}</Text>
			<Text style={styles.info}>{info}</Text>
		</View>
	</View>
);

const Marker = ({ name }) => <Image source={NODE_IMAGES[name]} style={styles.marker} />;

// The dot of LocationMarker.
const LocationDot = ({ color }) => (
	<View style={[styles.halo, { backgroundColor: `${color}38` }]}>
		<View style={[styles.dot, { backgroundColor: color }]} />
	</View>
);

// How current what the map shows is: when each kind of data came, what it covers and how often it is refreshed, and what the device holds for use without a connection.
const DataGroup = () => {
	const { formatNumber, t } = useI18n();
	const formatDownload = useDownloadTime();
	const { region, nodes, fetchedAt } = useNodes();
	const status = useNodesStatus();
	const radio = useRadioPresetsState();
	const { areas } = useOfflineAreas();
	const failed = status.phase === 'failed' && !status.canceled;
	const presetCount = radio.presets?.length ?? 0;
	const areaBytes = areas.reduce((sum, area) => sum + area.bytes, 0);

	const presets = () => {
		if (!presetCount) return t(radio.syncing ? 'mobile:presets.downloading' : 'mobile:presets.missing');

		return [formatNumber(presetCount), radio.fetchedAt === null ? null : formatDownload(radio.fetchedAt)].filter(Boolean).join(' · ');
	};

	return (
		<Group title={t('mobile:info.data.title')}>
			<ValueRow key="nodes" label={t('mobile:info.data.nodes')} value={t('mobile:info.data.nodesValue', { nodes: formatNumber(nodes.length), region: t(`mobile:info.data.region.${region}`) })} />
			<ValueRow key="downloaded" label={t('mobile:info.data.downloaded')} value={fetchedAt ? formatDownload(fetchedAt) : t('mobile:nodeData.missing')} />
			<ValueRow key="refresh" label={t('mobile:info.data.refresh')} value={t('mobile:info.data.every', { minutes: NODES_MAX_AGE_MS[region] / MINUTE_MS })} />
			{(isSyncing(status) || failed) && <ValueRow key="state" label={t('mobile:info.data.state')} value={t(failed ? 'mobile:info.data.failed' : 'mobile:info.data.updating')} error={failed} />}
			<ValueRow key="presets" label={t('mobile:info.data.presets')} value={presets()} />
			<ValueRow key="maps" label={t('mobile:info.data.maps')} value={areas.length ? t('mobile:info.data.areas', { count: areas.length, areas: formatNumber(areas.length), size: toMegabytes(areaBytes) }) : t('mobile:info.data.none')} />
			<ValueRow key="source" label={t('mobile:info.data.source')} value="map.meshcore.io" />
		</Group>
	);
};

const NodeTypes = () => {
	const { formatNumber, t } = useI18n();
	const { byType } = useNodes();

	return (
		<Section title={t('mobile:legend.types')}>
			<View style={styles.types}>
				{NODE_TYPES.map(type => (
					<View key={type} style={styles.type} accessible>
						<View style={[styles.typeIcon, tint(NODE_TYPE_COLORS[type])]}><Icon name={NODE_TYPE_ICONS[type]} size={22} color={NODE_TYPE_COLORS[type]} /></View>
						<View style={styles.text}>
							<Text style={styles.title} numberOfLines={1}>{t(`node:types.${NODE_TYPE_KEYS[type]}`)}</Text>
							<Text style={styles.info}>{formatNumber(byType[type]?.length ?? 0)}</Text>
						</View>
					</View>
				))}
			</View>
		</Section>
	);
};

const Markers = () => {
	const { t } = useI18n();
	const { accentDark } = useTheme();

	return (
		<>
			<Group title={t('mobile:legend.updates')}>
				<Hint key="note">{t('mobile:legend.updatesNote')}</Hint>
				{NODE_STATUSES.map(status => <Row key={status} symbol={<Marker name={`repeater-${status}`} />} title={t(`node:status.${status}`)} info={t(`mobile:legend.age.${status}`, AGES[status])} />)}
				<Row key="client" symbol={<Marker name="client-glyph" />} title={t('node:types.client')} info={t('mobile:legend.clientColor')} />
			</Group>
			<Group title={t('mobile:legend.onMap')}>
				<Row
					key="cluster"
					symbol={<View style={[styles.cluster, { backgroundColor: accentDark }]}><Text style={styles.clusterCount}>8</Text></View>}
					title={t('mobile:legend.cluster.title')}
					info={t('mobile:legend.cluster.info')}
				/>
				<Row key="device" symbol={<LocationDot color={colors.blue} />} title={t('mobile:legend.device.title')} info={t('mobile:legend.device.info')} />
				<Row key="manual" symbol={<LocationDot color={colors.amber} />} title={t('mobile:legend.manual.title')} info={t('mobile:legend.manual.info')} />
			</Group>
		</>
	);
};

export const InfoSheet = ({ visible, onClose }) => {
	const { t } = useI18n();
	const [changelog, setChangelog] = useState(false);

	const close = () => {
		setChangelog(false);
		onClose();
	};
	const back = () => setChangelog(false);

	return (
		<Sheet
			visible={visible}
			title={changelog ? t('legend:changelog') : t('mobile:info.title')}
			onClose={close}
			onBack={changelog ? back : undefined}
			scrollKey={changelog ? 'changelog' : 'info'}
			footer={changelog ? <Button variant="secondary" icon="chevron-left" label={t('mobile:info.back')} onPress={back} /> : null}
		>
			{changelog ? <Changelog /> : (
				<>
					<DataGroup />
					<NodeTypes />
					<Markers />
					<AboutSection />
					<View style={styles.actions}>
						<Button variant="secondary" label={t('legend:changelog')} onPress={() => setChangelog(true)} />
						<Button variant="ghost" icon="github" label={t('common:githubTooltip')} onPress={() => openLink(GITHUB_URL)} />
					</View>
				</>
			)}
		</Sheet>
	);
};
