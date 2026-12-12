import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { formatDistance, pathSegments, totalDistance } from '@meshcore-map/core/geo';
import { buildMeasureQuery } from '@meshcore-map/core/links';
import { buildMeshCorePath, MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel, PATH_HASH_SIZES } from '@meshcore-map/core/measure';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { indexOfSamePoint, pointFromLink } from '@meshcore-map/core/points';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { useTheme } from '../state/ThemeContext';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { ErrorText, Hint } from '../ui/Field';
import { SegmentedControl } from '../ui/Choice';
import { Dropdown } from '../ui/Dropdown';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { ActionRow } from '../ui/Layout';
import { Heading } from '../ui/Section';
import { useToast } from '../ui/Toast';
import { ToolPanel } from '../ui/ToolPanel';
import { Touchable } from '../ui/Touchable';
import { card, colors, CONTROL_HEIGHT, MIN_TOUCH, radius, spacing, tint, typography } from '../theme';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { useMapPicker } from './useMapPicker';
import { useOnMount, useOverlayCleanup } from './hooks';

const MARKER_SIZE = 24;
// A row of the points is only as tall as it looks; the remove button reaches the touch size with its hit slop, not with its box.
const POINT_ROW_HEIGHT = 36;
const LABEL_MENU_WIDTH = 170;
// Degrees shown around a point the map is moved to: a few hundred meters each way.
const POINT_MARGIN = 0.003;

const styles = StyleSheet.create({
	summary: { ...card, borderWidth: 1, gap: 2 },
	summaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
	total: { ...typography.display, fontSize: 30, fontFamily: 'monospace' },
	count: { ...typography.caption, color: colors.text, backgroundColor: colors.chip, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 2 },
	box: { backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
	boxHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH, paddingLeft: spacing.md, paddingRight: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
	boxTitle: { flex: 1 },
	boxBody: { gap: spacing.sm, padding: spacing.md },
	labelMenu: { width: LABEL_MENU_WIDTH },
	points: { paddingVertical: spacing.xs },
	point: { minHeight: POINT_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md },
	marker: { width: MARKER_SIZE, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
	link: { position: 'absolute', width: 2, height: (POINT_ROW_HEIGHT - MARKER_SIZE) / 2, backgroundColor: `${colors.blue}80` },
	linkUp: { top: 0 },
	linkDown: { bottom: 0 },
	number: { width: MARKER_SIZE, height: MARKER_SIZE, borderRadius: radius.full, borderWidth: 2, borderColor: colors.blue, backgroundColor: `${colors.blue}40`, alignItems: 'center', justifyContent: 'center' },
	numberText: { ...typography.small, color: colors.text, fontWeight: '700' },
	goto: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	name: { ...typography.body, flex: 1 },
	distance: { ...typography.mono, color: colors.text, fontWeight: '700', backgroundColor: colors.chip, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
	remove: { width: POINT_ROW_HEIGHT, height: POINT_ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
	pathRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	path: { flex: 1, minHeight: CONTROL_HEIGHT, justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.chip, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
	pathText: { ...typography.mono, color: colors.blue },
	note: typography.caption,
});

const COLOR = colors.blue;
export const MeasureTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [points, setPoints] = useState(() => initial?.map(point => pointFromLink(point, nodes)) ?? []);
	const { settings, update } = useSettings();
	const { measureLabelMode: labelMode, measureHashSize: hashSize } = settings;
	const share = useShareLink();
	const { accent, accentBright } = useTheme();
	const showToast = useToast();

	// Tapping a point again takes it off, as on the website, so one place is never measured to itself.
	useMapPicker(setPicker, point => setPoints(current => {
		const same = indexOfSamePoint(current, point);

		return same === -1 ? [...current, point] : current.filter((_, index) => index !== same);
	}), { map: true, node: true });

	useOverlayCleanup(setOverlay);

	useOnMount(() => {
		if (initial) fitTo(boundsOf(initial));
	});

	const labelOf = useCallback((point, index) => measurePointLabel({ mode: labelMode, key: point.key, name: point.label, fallback: t('common:point.fallback', { n: index + 1 }) }), [labelMode, t]);

	useEffect(() => {
		setOverlay(buildPathFeatures(points, { color: COLOR, labelFor: (p, i) => String(labelOf(p, i)) }));
	}, [points, labelOf, setOverlay]);

	const segments = useMemo(() => pathSegments(points), [points]);
	const total = totalDistance(segments);
	// Fitted rather than flown to, so the point lands above the panel.
	const showPoint = ({ lat, lng }) => fitTo(boundsOf([{ lat: lat - POINT_MARGIN, lng: lng - POINT_MARGIN }, { lat: lat + POINT_MARGIN, lng: lng + POINT_MARGIN }]));
	const nameOf = (p, i) => labelMode === 'name' && !p.label && p.key ? truncateKey(p.key) : labelOf(p, i);
	const meshPath = buildMeshCorePath(points, hashSize);

	const copyPath = async () => {
		await Clipboard.setStringAsync(meshPath.text);
		haptics.success();
		showToast(t('measure:path.copied'));
	};

	const footer = (
		<ActionRow>
			<Button fit variant="secondary" icon="undo" label={t('measure:undo')} disabled={points.length === 0} onPress={() => setPoints(current => current.slice(0, -1))} />
			<Button fit variant="ghost" icon="trash" label={t('common:clear')} disabled={points.length === 0} onPress={() => setPoints([])} />
			<Button fit icon="share" label={t('common:share')} disabled={points.length === 0} onPress={() => share(buildMeasureQuery(points))} />
		</ActionRow>
	);

	return (
		<ToolPanel icon="ruler" title={t('measure:title')} onClose={onClose} footer={footer}>
			{points.length === 0 && <Hint>{t('measure:hint')}</Hint>}
			{points.length === 1 && <Hint>{t('measure:selectSecondPoint')}</Hint>}
			{segments.length > 0 && (
				<View style={[styles.summary, tint(accent)]}>
					<Heading>{t('measure:total')}</Heading>
					<View style={styles.summaryRow}>
						<Text style={[styles.total, { color: accentBright }]}>{formatDistance(total)}</Text>
						<Text style={styles.count}>{t('measure:pointCount', { count: points.length })}</Text>
					</View>
				</View>
			)}
			{points.length > 0 && (
				<>
					<View style={styles.box}>
						<View style={styles.boxHead}>
							<View style={styles.boxTitle}><Heading>{t('measure:labelsTitle')}</Heading></View>
							<View style={styles.labelMenu}>
								<Dropdown value={labelMode} onChange={mode => update({ measureLabelMode: mode })} options={MEASURE_LABEL_MODES.map(mode => ({ value: mode, label: t(measureLabelModeKey(mode)) }))} accessibilityLabel={t('measure:labelsTitle')} />
							</View>
						</View>
						<View style={styles.points}>
							{points.map((point, i) => (
								<View key={i} style={styles.point}>
									<Touchable style={styles.goto} onPress={() => showPoint(point)}>
										<View style={styles.marker}>
											{i > 0 && <View style={[styles.link, styles.linkUp]} />}
											{i < points.length - 1 && <View style={[styles.link, styles.linkDown]} />}
											<View style={styles.number}><Text style={styles.numberText}>{i + 1}</Text></View>
										</View>
										<Text style={styles.name} numberOfLines={1}>{nameOf(point, i)}</Text>
										{i > 0 && <Text style={styles.distance}>+{formatDistance(segments[i - 1].distance)}</Text>}
									</Touchable>
									<Touchable style={styles.remove} hitSlop={(MIN_TOUCH - POINT_ROW_HEIGHT) / 2} onPress={() => setPoints(current => current.filter((_, index) => index !== i))} accessibilityLabel={t('measure:removePoint', { n: i + 1 })}>
										<Icon name="close" size={16} color={colors.textMuted} />
									</Touchable>
								</View>
							))}
						</View>
					</View>
					<View style={styles.box}>
						<View style={styles.boxHead}>
							<Heading>{t('measure:path.title')}</Heading>
						</View>
						<View style={styles.boxBody}>
							<SegmentedControl value={hashSize} onChange={size => update({ measureHashSize: size })} options={PATH_HASH_SIZES.map(size => ({ value: size, label: t(measureLabelModeKey(String(size))) }))} />
							{meshPath.text ? (
								<>
									<View style={styles.pathRow}>
										{/* Zero-width spaces let a long path wrap between hops, not inside one; the button copies the text without them. */}
										<View style={styles.path}><Text style={styles.pathText}>{meshPath.text.replaceAll(',', ',\u200b')}</Text></View>
										<Button variant="secondary" icon="copy" label={t('common:copy')} onPress={copyPath} />
									</View>
									<Hint style={styles.note}>{t('measure:path.desc')}</Hint>
									{meshPath.tooLong && <ErrorText>{t('measure:path.tooLong', { max: meshPath.maxHops })}</ErrorText>}
									{!meshPath.tooLong && meshPath.skipped > 0 && <Hint style={styles.note}>{t('measure:path.skipped', { count: meshPath.skipped })}</Hint>}
								</>
							) : <Hint style={styles.note}>{t('measure:path.empty')}</Hint>}
						</View>
					</View>
				</>
			)}
		</ToolPanel>
	);
};
