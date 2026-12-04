import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { DEFAULT_ELEVATION_SOURCE } from '@meshcore-map/core/elevation-providers';
import { formatDistance, haversineDistance } from '@meshcore-map/core/geo';
import { buildTerrainQuery } from '@meshcore-map/core/links';
import { analyzeLineOfSight, clearanceAt, DEFAULT_ANTENNA_HEIGHTS, LOS_MIN_DISTANCE_M, LOS_SAMPLE_COUNT, sampleLine } from '@meshcore-map/core/los';
import { getElevations } from '../data/appConfig';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { ErrorText, Field, Hint } from '../ui/Field';
import { ActionRow } from '../ui/Layout';
import { Stat } from '../ui/Section';
import { ToolPanel } from '../ui/ToolPanel';
import { card, colors, spacing, typography } from '../theme';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { PointField } from './PointField';
import { pointFromLink } from './points';
import { useMapPicker } from './useMapPicker';
import { useOverlayCleanup } from './useOverlayCleanup';
import { usePointInput } from './usePointInput';
import { useTask } from './useTask';

const CHART_WIDTH = 320;
const CHART_HEIGHT = 120;
const CHART_PAD = 8;
const COLOR = colors.amber;

const styles = StyleSheet.create({
	heights: { flexDirection: 'row', gap: spacing.sm },
	heightField: { flex: 1 },
	stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	chart: { ...card, padding: 0, overflow: 'hidden' },
	legend: { flexDirection: 'row', justifyContent: 'space-between' },
	legendText: { ...typography.secondary, fontWeight: '700' },
});

const ElevationProfile = ({ result }) => {
	const { elevations, distances, total, elevA, elevB } = result;
	const lo = Math.min(...elevations, elevA, elevB);
	const hi = Math.max(...elevations, elevA, elevB);
	const span = Math.max(hi - lo, 1);
	const plotW = CHART_WIDTH - 2 * CHART_PAD;
	const plotH = CHART_HEIGHT - 2 * CHART_PAD;
	const x = d => CHART_PAD + (d / total) * plotW;
	const y = e => CHART_PAD + plotH - ((e - lo) / span) * plotH;

	const terrain = elevations.map((e, i) => `${x(distances[i]).toFixed(1)},${y(e).toFixed(1)}`).join(' ');
	const area = `${x(0)},${CHART_PAD + plotH} ${terrain} ${x(total)},${CHART_PAD + plotH}`;

	return (
		<View style={styles.chart} accessibilityRole="image">
			<Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
				<Polygon points={area} fill={colors.textMuted} fillOpacity={0.2} stroke={colors.textMuted} strokeWidth={1.5} />
				<Line x1={x(0)} y1={y(elevA)} x2={x(total)} y2={y(elevB)} stroke={result.obstructed ? colors.redBright : colors.green} strokeWidth={2} strokeDasharray="5 4" />
				{elevations.map((elevation, i) => clearanceAt({ elevation, d: distances[i], total, elevA, elevB }) < 0 && (
					<Circle key={i} cx={x(distances[i])} cy={y(elevation)} r={3} fill={colors.redBright} />
				))}
				<Circle cx={x(0)} cy={y(elevA)} r={4.5} fill={colors.blue} />
				<Circle cx={x(total)} cy={y(elevB)} r={4.5} fill={colors.red} />
			</Svg>
		</View>
	);
};

export const TerrainTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, config, elevationSource, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [heights, setHeights] = useState(() => ({ a: String(initial?.heightA ?? DEFAULT_ANTENNA_HEIGHTS.a), b: String(initial?.heightB ?? DEFAULT_ANTENNA_HEIGHTS.b) }));
	const [linked] = useState(() => initial && { a: pointFromLink(initial.a, nodes), b: pointFromLink(initial.b, nodes) });
	const [picking, setPicking] = useState(null);
	const [result, setResult] = useState(null);
	const task = useTask();
	const share = useShareLink();

	// A new point makes the running analysis and its result obsolete.
	const discardResult = () => {
		task.cancel();
		setResult(null);
	};
	const points = { a: usePointInput(nodes, discardResult, linked?.a), b: usePointInput(nodes, discardResult, linked?.b) };
	const { point: a } = points.a;
	const { point: b } = points.b;

	useMapPicker(setPicker, picking !== null, point => {
		points[picking].assign(point);
		setPicking(picking === 'a' ? 'b' : null);
	});

	useOverlayCleanup(setOverlay);

	useEffect(() => {
		if (linked) fitTo(boundsOf([linked.a, linked.b]));
	}, []);

	useEffect(() => {
		const list = [a && { ...a, label: 'A' }, b && { ...b, label: 'B' }].filter(Boolean);
		setOverlay(buildPathFeatures(list, { color: COLOR, labelFor: p => p.label, segmentLabels: false }));
	}, [a, b, setOverlay]);

	// Both points as the fields say now, or null with an explanation shown.
	const resolvePoints = () => {
		const resolved = [points.a.resolve(), points.b.resolve()];
		if (resolved.every(Boolean)) return resolved;

		task.setError(t('terrain:selectBothPoints'));
		return null;
	};

	const analyze = () => {
		const resolved = resolvePoints();
		if (!resolved) return undefined;

		const [from, to] = resolved;
		if (haversineDistance(from, to) < LOS_MIN_DISTANCE_M) return task.setError(t('terrain:pointsTooClose'));

		return task.run(async signal => {
			const samplePoints = sampleLine(from, to, LOS_SAMPLE_COUNT);
			const elevations = await getElevations(config.sefinekApi, samplePoints, { signal });

			setResult({ ...analyzeLineOfSight({ pointA: from, samplePoints, elevations, heightA: Number(heights.a) || 0, heightB: Number(heights.b) || 0 }), elevations });
			fitTo(boundsOf(resolved));
		}, t('common:fetchElevationFailed'));
	};

	const sharePoints = () => {
		const resolved = resolvePoints();
		if (resolved) share(buildTerrainQuery(resolved, [heights.a, heights.b]));
	};

	const reset = () => {
		discardResult();
		setPicking(null);
		points.a.clear();
		points.b.clear();
	};

	const renderPoint = key => (
		<PointField
			label={key.toUpperCase()}
			value={points[key].text}
			placeholder={t('common:nodeNamePlaceholder')}
			picking={picking === key}
			pickLabel={t('common:pickOnMap')}
			onChangeText={points[key].setText}
			onEndEditing={points[key].resolve}
			onTogglePick={() => setPicking(picking === key ? null : key)}
		/>
	);

	const heightField = key => (
		<View style={styles.heightField}>
			<Field label={t(`terrain:antennaHeight${key.toUpperCase()}`)} value={heights[key]} onChangeText={text => setHeights(current => ({ ...current, [key]: text }))} keyboardType="numeric" />
		</View>
	);

	const unavailable = !config?.features?.terrain || !config?.sefinekApi;
	const blocked = unavailable ? 'common:toolUnavailable' : elevationSource !== DEFAULT_ELEVATION_SOURCE ? 'common:elevationSourceUnsupported' : null;

	return (
		<ToolPanel icon="terrain" title={t('terrain:title')} onClose={onClose}>
			{blocked ? <Hint>{t(blocked)}</Hint> : (
				<>
					<Hint>{t('terrain:desc')}</Hint>
					<Hint>{t('mobile:tools.needsConnection')}</Hint>
					{renderPoint('a')}
					{renderPoint('b')}
					<View style={styles.heights}>
						{heightField('a')}
						{heightField('b')}
					</View>
					{task.error && <ErrorText>{task.error}</ErrorText>}
					<ActionRow>
						<Button grow label={task.busy ? t('common:fetchingElevation') : t('terrain:analyze')} disabled={task.busy} onPress={analyze} />
						<Button grow variant="secondary" label={t('common:share')} disabled={!points.a.text || !points.b.text} onPress={sharePoints} />
						<Button grow variant="ghost" label={t('common:clear')} onPress={reset} />
					</ActionRow>
					{result && (
						<>
							<View style={styles.stats}>
								<Stat label={t('terrain:distance')} value={formatDistance(result.total)} />
								<Stat label={t('terrain:opticalVisibility')} value={result.obstructed ? t('terrain:blocked') : t('terrain:lineOfSightClear')} tone={result.obstructed ? 'bad' : 'good'} />
								<Stat label={t('terrain:smallestClearance')} value={`${Math.round(result.worstClearance)} m`} />
							</View>
							<ElevationProfile result={result} />
							<View style={styles.legend}>
								<Text style={styles.legendText}>A</Text>
								<Text style={styles.legendText}>B</Text>
							</View>
						</>
					)}
				</>
			)}
		</ToolPanel>
	);
};
