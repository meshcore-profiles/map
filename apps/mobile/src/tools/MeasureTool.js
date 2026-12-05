import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { formatDistance, pathSegments, totalDistance } from '@meshcore-map/core/geo';
import { buildMeasureQuery } from '@meshcore-map/core/links';
import { buildMeshCorePath, MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel, PATH_HASH_SIZES } from '@meshcore-map/core/measure';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { pointFromLink } from '@meshcore-map/core/points';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { Chip, ChipScroll } from '../ui/Chip';
import { ErrorText, Hint } from '../ui/Field';
import { SegmentedControl } from '../ui/Choice';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { ActionRow } from '../ui/Layout';
import { Heading, Stat } from '../ui/Section';
import { useToast } from '../ui/Toast';
import { ToolPanel } from '../ui/ToolPanel';
import { Touchable } from '../ui/Touchable';
import { card, colors, MIN_TOUCH, spacing, typography } from '../theme';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { useMapPicker } from './useMapPicker';
import { useOnMount } from './useOnMount';
import { useOverlayCleanup } from './useOverlayCleanup';

const styles = StyleSheet.create({
	point: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	number: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
	numberText: { color: colors.text, fontSize: 12, fontWeight: '700' },
	name: { ...typography.body, flex: 1 },
	distance: typography.secondary,
	remove: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
	path: { ...card, padding: spacing.md },
	pathText: typography.mono,
});

const COLOR = colors.blue;
export const MeasureTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [points, setPoints] = useState(() => initial?.map(point => pointFromLink(point, nodes)) ?? []);
	const [labelMode, setLabelMode] = useState('name');
	const [hashSize, setHashSize] = useState(PATH_HASH_SIZES[0]);
	const share = useShareLink();
	const showToast = useToast();

	useMapPicker(setPicker, point => setPoints(current => [...current, point]), { map: true, node: true });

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
	const nameOf = (p, i) => labelMode === 'name' && !p.label && p.key ? truncateKey(p.key) : labelOf(p, i);
	const meshPath = buildMeshCorePath(points, hashSize);

	const copyPath = async () => {
		await Clipboard.setStringAsync(meshPath.text);
		haptics.success();
		showToast(t('measure:path.copied'));
	};

	const footer = (
		<ActionRow>
			<Button grow variant="secondary" label={t('measure:undo')} disabled={points.length === 0} onPress={() => setPoints(current => current.slice(0, -1))} />
			<Button grow variant="ghost" label={t('common:clear')} disabled={points.length === 0} onPress={() => setPoints([])} />
			<Button grow variant="secondary" label={t('common:share')} disabled={points.length === 0} onPress={() => share(buildMeasureQuery(points))} />
		</ActionRow>
	);

	return (
		<ToolPanel icon="ruler" title={t('measure:title')} onClose={onClose} footer={footer}>
			{points.length === 0 && <Hint>{t('measure:hint')}</Hint>}
			{points.length === 1 && <Hint>{t('measure:selectSecondPoint')}</Hint>}
			{segments.length > 0 && <Stat label={t('measure:total')} value={formatDistance(total)} />}
			{points.map((point, i) => (
				<View key={i} style={styles.point}>
					<View style={styles.number}><Text style={styles.numberText}>{i + 1}</Text></View>
					<Text style={styles.name} numberOfLines={1}>{nameOf(point, i)}</Text>
					{i > 0 && <Text style={styles.distance}>+{formatDistance(segments[i - 1].distance)}</Text>}
					<Touchable style={styles.remove} onPress={() => setPoints(current => current.filter((_, index) => index !== i))} accessibilityLabel={t('measure:removePoint', { n: i + 1 })}>
						<Icon name="close" size={16} color={colors.textMuted} />
					</Touchable>
				</View>
			))}
			{points.length > 0 && (
				<>
					<Heading>{t('measure:labelsTitle')}</Heading>
					<ChipScroll>
						{MEASURE_LABEL_MODES.map(mode => <Chip key={mode} label={t(measureLabelModeKey(mode))} selected={labelMode === mode} onPress={() => setLabelMode(mode)} />)}
					</ChipScroll>
					<Heading>{t('measure:path.title')}</Heading>
					<Hint>{t('measure:path.desc')}</Hint>
					<SegmentedControl value={hashSize} onChange={setHashSize} options={PATH_HASH_SIZES.map(size => ({ value: size, label: t(measureLabelModeKey(String(size))) }))} />
					{meshPath.text ? (
						<>
							<View style={styles.path}><Text style={styles.pathText} selectable>{meshPath.text}</Text></View>
							{meshPath.tooLong && <ErrorText>{t('measure:path.tooLong', { max: meshPath.maxHops })}</ErrorText>}
							{!meshPath.tooLong && meshPath.skipped > 0 && <Hint>{t('measure:path.skipped', { count: meshPath.skipped })}</Hint>}
							<Button variant="secondary" label={t('measure:path.copy')} onPress={copyPath} />
						</>
					) : <Hint>{t('measure:path.empty')}</Hint>}
				</>
			)}
		</ToolPanel>
	);
};
