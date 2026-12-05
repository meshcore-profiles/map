import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { formatDistance, pathSegments, totalDistance } from '@meshcore-map/core/geo';
import { buildMeasureQuery } from '@meshcore-map/core/links';
import { MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel } from '@meshcore-map/core/measure';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { pointFromLink } from '@meshcore-map/core/points';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { Chip, ChipScroll } from '../ui/Chip';
import { Hint } from '../ui/Field';
import { ActionRow, ValueRow } from '../ui/Layout';
import { Heading } from '../ui/Section';
import { ToolPanel } from '../ui/ToolPanel';
import { colors, typography } from '../theme';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { useMapPicker } from './useMapPicker';
import { useOnMount } from './useOnMount';
import { useOverlayCleanup } from './useOverlayCleanup';

const styles = StyleSheet.create({
	total: typography.display,
});

const COLOR = colors.blue;
export const MeasureTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [points, setPoints] = useState(() => initial?.map(point => pointFromLink(point, nodes)) ?? []);
	const [labelMode, setLabelMode] = useState('name');
	const share = useShareLink();

	useMapPicker(setPicker, point => setPoints(current => [...current, point]), { map: true, node: true });

	useOverlayCleanup(setOverlay);

	useOnMount(() => {
		if (initial) fitTo(boundsOf(initial));
	});

	const labelOf = useCallback((point, index) => measurePointLabel({ mode: labelMode, key: point.key, name: point.label, fallback: t('common:pointFallback', { n: index + 1 }) }), [labelMode, t]);

	useEffect(() => {
		setOverlay(buildPathFeatures(points, { color: COLOR, labelFor: (p, i) => String(labelOf(p, i)) }));
	}, [points, labelOf, setOverlay]);

	const segments = useMemo(() => pathSegments(points), [points]);
	const total = totalDistance(segments);
	const nameOf = (p, i) => labelMode === 'name' && !p.label && p.key ? truncateKey(p.key) : labelOf(p, i);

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
			{points.length > 1 && <Text style={styles.total}>{formatDistance(total)}</Text>}
			{segments.map((s, i) => <ValueRow key={i} label={`${nameOf(s.from, i)} → ${nameOf(s.to, i + 1)}`} value={formatDistance(s.distance)} />)}
			{points.length > 0 && (
				<>
					<Heading>{t('measure:labelsHeading')}</Heading>
					<ChipScroll>
						{MEASURE_LABEL_MODES.map(mode => <Chip key={mode} label={t(measureLabelModeKey(mode))} selected={labelMode === mode} onPress={() => setLabelMode(mode)} />)}
					</ChipScroll>
				</>
			)}
		</ToolPanel>
	);
};
