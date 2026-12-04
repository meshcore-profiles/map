import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { CLUSTER_TIERS } from '@meshcore-map/core/clusters';
import { NODE_TYPE_COLORS } from '@meshcore-map/core/colors';
import { NODE_STATUSES, NODE_TYPE_KEYS, NODE_TYPES, STATUS_AGE_DAYS } from '@meshcore-map/core/nodes';
import { APP_VERSION } from '../config';
import { useI18n } from '../i18n';
import { useNodes } from '../state/NodesContext';
import { useTheme } from '../state/ThemeContext';
import { card, colors, NODE_TYPE_ICONS, radius, spacing, tint, typography } from '../theme';
import { Button } from '../ui/Button';
import { Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { ValueRow } from '../ui/Layout';
import { Group, Section } from '../ui/Section';
import { Sheet } from '../ui/Sheet';
import { Changelog } from './Changelog';
import { NODE_IMAGES } from './nodeImages';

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
							<Text style={styles.title} numberOfLines={1}>{t(`map:nodeTypes.${NODE_TYPE_KEYS[type]}`)}</Text>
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
				{NODE_STATUSES.map(status => <Row key={status} symbol={<Marker name={`repeater-${status}`} />} title={t(`map:updateStatus.${status}`)} info={t(`mobile:legend.age.${status}`, AGES[status])} />)}
				<Row key="client" symbol={<Marker name="client-glyph" />} title={t('map:nodeTypes.client')} info={t('mobile:legend.clientColor')} />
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

export const LegendSheet = ({ visible, onClose }) => {
	const { formatDateTime, t } = useI18n();
	const { fetchedAt } = useNodes();
	const [changelog, setChangelog] = useState(false);

	const close = () => {
		setChangelog(false);
		onClose();
	};
	const back = () => setChangelog(false);

	return (
		<Sheet
			visible={visible}
			title={changelog ? t('legend:changelogButton') : t('legend:toggleTitle')}
			onClose={close}
			onBack={changelog ? back : undefined}
			scrollKey={changelog ? 'changelog' : 'legend'}
			footer={changelog ? <Button variant="secondary" icon="chevron-left" label={t('mobile:legend.back')} onPress={back} /> : null}
		>
			{changelog ? <Changelog /> : (
				<>
					<NodeTypes />
					<Markers />
					<Group title={t('mobile:legend.about')}>
						<ValueRow key="data" label={t('mobile:legend.dataUpdate')} value={fetchedAt ? formatDateTime(new Date(fetchedAt)) : '-'} />
						<ValueRow key="version" label={t('mobile:legend.appVersion')} value={APP_VERSION} />
					</Group>
					<Button variant="secondary" label={t('legend:changelogButton')} onPress={() => setChangelog(true)} />
				</>
			)}
		</Sheet>
	);
};
