import { useEffect, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { NODE_TYPE_COLORS, STATUS_COLORS } from '@meshcore-map/core/colors';
import { buildContactUrl } from '@meshcore-map/core/contact';
import { CONTACT_ADDABLE_TYPES, NODE_TYPE_KEYS, formatTimeAgo } from '@meshcore-map/core/nodes';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { radioPresetName } from '@meshcore-map/core/presets';
import { formatRadioValue, RADIO_FILTER_KEYS } from '@meshcore-map/core/radio-filter-utils';
import { COPY_FEEDBACK_MS } from '@meshcore-map/core/toast';
import { API_BASE } from '../config';
import { useRadioPresets } from '../data/appConfig';
import { useI18n } from '../i18n';
import { NodeDeletionDialog } from './NodeDeletionDialog';
import { useTheme } from '../state/ThemeContext';
import { card, colors, MIN_TOUCH, NODE_TYPE_ICONS, radius, spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { useDialog } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { ActionRow } from '../ui/Layout';
import { QrCode } from '../ui/QrCode';
import { Tooltip } from '../ui/Tooltip';
import { DockedSheet } from '../ui/Sheet';

const styles = StyleSheet.create({
	meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
	metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
	metaText: typography.secondary,
	dot: { width: 8, height: 8, borderRadius: 4 },
	separator: { ...typography.secondary, color: colors.borderStrong },
	header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
	qr: { borderRadius: radius.sm, overflow: 'hidden' },
	info: { flex: 1, gap: spacing.sm },
	infoLabel: { ...typography.secondary, fontWeight: '600' },
	infoValue: typography.label,
	infoSub: typography.secondary,
	radio: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	radioChip: { backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 6 },
	radioText: { ...typography.caption, color: colors.text, fontVariant: ['tabular-nums'] },
	key: { ...card, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: 0, paddingLeft: spacing.md, minHeight: MIN_TOUCH },
	keyText: { ...typography.mono, flex: 1, color: colors.text },
	copy: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
	report: { alignSelf: 'flex-start', minHeight: MIN_TOUCH, justifyContent: 'center' },
	reportText: { ...typography.action, color: colors.redBright },
});

const QR_SIZE = 128;

const Meta = ({ node }) => {
	const { t } = useI18n();

	return (
		<View style={styles.meta}>
			<View style={styles.metaItem}>
				<Icon name={NODE_TYPE_ICONS[node.type]} size={16} color={NODE_TYPE_COLORS[node.type]} />
				<Text style={styles.metaText}>{t(`map:nodeTypes.${NODE_TYPE_KEYS[node.type]}`)}</Text>
			</View>
			<Text style={styles.separator}>/</Text>
			<View style={styles.metaItem}>
				<View style={[styles.dot, { backgroundColor: STATUS_COLORS[node.status] }]} />
				<Text style={styles.metaText}>{t(`map:updateStatus.${node.status}`)}</Text>
			</View>
		</View>
	);
};

const InfoRow = ({ label, value, sub }) => (
	<View>
		<Text style={styles.infoLabel}>{label}</Text>
		<Text style={styles.infoValue}>{value}</Text>
		{sub && <Text style={styles.infoSub}>{sub}</Text>}
	</View>
);

// The preset is matched by frequency, bandwidth and spreading factor, like on the website; null while the preset list is loading.
// null until the presets arrive.
const getPresetLabel = (node, presets, t) => presets ? radioPresetName(presets, node.params, t) : null;

const Info = ({ node }) => {
	const { formatDateTime, t, tRaw, plural } = useI18n();
	const timeAgo = date => formatTimeAgo(date.getTime(), { t, tRaw, plural });

	return (
		<View style={styles.info}>
			<InfoRow label={t('map:columns.insertedDate')} value={timeAgo(node.insertDate)} sub={formatDateTime(node.insertDate)} />
			{node.updatedDate && <InfoRow label={t('map:columns.updatedDate')} value={timeAgo(node.updatedDate)} sub={formatDateTime(node.updatedDate)} />}
		</View>
	);
};

const Preset = ({ node }) => {
	const { t } = useI18n();
	const presets = useRadioPresets();
	const preset = getPresetLabel(node, presets, t);

	return preset && <InfoRow label={t('map:columns.preset')} value={preset} />;
};

const NodePanel = ({ node, visible, onClose, onExited }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const [copied, setCopied] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const dialog = useDialog();

	useEffect(() => {
		setCopied(false);
		setDeleting(false);
	}, [node.public_key]);

	useEffect(() => {
		if (!copied) return undefined;

		const timer = setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
		return () => clearTimeout(timer);
	}, [copied]);

	const radio = RADIO_FILTER_KEYS.filter(key => node.radio[key] !== 'unknown');

	const copyKey = async () => {
		await Clipboard.setStringAsync(node.public_key);
		haptics.success();
		setCopied(true);
	};

	const share = () => Share.share({ message: `${node.adv_name}\n${API_BASE}/?node=${node.public_key}` }).catch(err => console.warn('Share failed:', err.message));

	const addContact = async () => {
		try {
			await Linking.openURL(buildContactUrl(node));
		} catch {
			dialog.notify({ title: t('map:addContactErrorTitle'), message: t('map:addContactErrorText') });
		}
	};

	return (
		<>
			<DockedSheet
				title={node.adv_name}
				visible={visible}
				onClose={onClose}
				onExited={onExited}
				footer={(
					<ActionRow>
						<Button grow variant="secondary" icon="link" label={t('common:share')} onPress={share} />
						{CONTACT_ADDABLE_TYPES.includes(node.type) && <Button grow icon="plus" label={t('map:addContact')} onPress={addContact} />}
					</ActionRow>
				)}
			>
				<Meta node={node} />
				<View style={styles.header}>
					<View style={styles.qr} accessible accessibilityLabel={t('map:addContact')}>
						<QrCode value={buildContactUrl(node)} size={QR_SIZE} />
					</View>
					<Info node={node} />
				</View>
				<Preset node={node} />
				{radio.length > 0 && (
					<View style={styles.radio}>
						{radio.map(key => (
							<Tooltip key={key} text={t(`map:radioParams.${key}`)} style={styles.radioChip} accessibilityLabel={`${t(`map:radioParams.${key}`)}: ${node.params[key]}`}>
								<Text style={styles.radioText}>{formatRadioValue(key, node.params[key])}</Text>
							</Tooltip>
						))}
					</View>
				)}
				<Tooltip text={t('map:copyPublicKey')} style={styles.key} onPress={copyKey} accessibilityRole="button" accessibilityLabel={t('map:copyPublicKey')}>
					<Text style={styles.keyText} numberOfLines={1}>{truncateKey(node.public_key, 12)}</Text>
					<View style={styles.copy}>
						<Icon name={copied ? 'check' : 'copy'} size={18} color={copied ? colors.green : accentBright} />
					</View>
				</Tooltip>
				<Pressable style={styles.report} onPress={() => setDeleting(true)} accessibilityRole="button" accessibilityHint={t('map:reportDeletionTitle')}>
					<Text style={styles.reportText}>{t('map:reportDeletion')}</Text>
				</Pressable>
			</DockedSheet>
			<NodeDeletionDialog node={node} visible={deleting} onClose={() => setDeleting(false)} />
		</>
	);
};

// Stays mounted for the slide-out animation after the parent clears `node`.
export const NodeSheet = ({ node, onClose }) => {
	const [lastNode, setLastNode] = useState(node);

	useEffect(() => {
		if (node) setLastNode(node);
	}, [node]);

	const display = node ?? lastNode;
	if (!display) return null;

	return <NodePanel node={display} visible={Boolean(node)} onClose={onClose} onExited={() => setLastNode(null)} />;
};
