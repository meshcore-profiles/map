import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { formatDistance, haversineDistance } from '@meshcore-map/core/geo';
import { MEASURE_LABEL_MODES, measureLabelModeKey, measurePointLabel } from '@meshcore-map/core/measure';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { Chip, ChipScroll } from '../ui/Chip';
import { Hint } from '../ui/Field';
import { ActionRow, ValueRow } from '../ui/Layout';
import { Heading } from '../ui/Section';
import { ToolPanel } from '../ui/ToolPanel';
import { colors } from '../theme';
import { buildPathFeatures } from './pathFeatures';
import { useMapPicker } from './useMapPicker';
import { useOverlayCleanup } from './useOverlayCleanup';

const styles = StyleSheet.create({
	total: { color: colors.text, fontSize: 24, fontWeight: '700' },
});

const COLOR = colors.blue;
export const MeasureTool = ({ ctx }) => {
	const { t } = useI18n();
	const { setOverlay, setPicker, onClose } = ctx;
	const [points, setPoints] = useState([]);
	const [labelMode, setLabelMode] = useState('name');
	const share = useShareLink();

	useMapPicker(setPicker, true, point => setPoints(current => [...current, point]));

	useOverlayCleanup(setOverlay);

	const labelOf = (point, index) => measurePointLabel({ mode: labelMode, key: point.key, name: point.label, fallback: t('common:pointFallback', { n: index + 1 }) });

	useEffect(() => {
		setOverlay(buildPathFeatures(points, { color: COLOR, labelFor: (p, i) => String(labelOf(p, i)) }));
	}, [points, labelMode, setOverlay, t]);

	const segments = useMemo(() => points.slice(1).map((to, i) => ({ from: points[i], to, distance: haversineDistance(points[i], to) })), [points]);
	const total = segments.reduce((sum, s) => sum + s.distance, 0);
	const nameOf = (p, i) => labelMode === 'name' && !p.label && p.key ? truncateKey(p.key) : labelOf(p, i);

	return (
		<ToolPanel icon="ruler" title={t('measure:title')} onClose={onClose}>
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
			<ActionRow>
				<Button grow variant="secondary" label={t('measure:undo')} disabled={points.length === 0} onPress={() => setPoints(current => current.slice(0, -1))} />
				<Button grow variant="ghost" label={t('common:clear')} disabled={points.length === 0} onPress={() => setPoints([])} />
				<Button grow variant="secondary" label={t('common:share')} disabled={points.length === 0} onPress={() => share(`measure=${points.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';')}`)} />
			</ActionRow>
		</ToolPanel>
	);
};
