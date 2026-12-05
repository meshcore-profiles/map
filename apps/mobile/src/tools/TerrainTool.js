import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { formatDistance, haversineDistance } from '@meshcore-map/core/geo';
import { buildTerrainQuery } from '@meshcore-map/core/links';
import { analyzeLineOfSight, clearanceAt, DEFAULT_ANTENNA_HEIGHTS, LOS_MIN_DISTANCE_M, LOS_SAMPLE_COUNT, sampleLine, tooCloseForSight } from '@meshcore-map/core/los';
import { pointFromLink, pointFromNode } from '@meshcore-map/core/points';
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
import { ToolHelp } from './ToolHelp';
import { useMapPicker } from './useMapPicker';
import { useOnMount } from './useOnMount';
import { useOverlayCleanup } from './useOverlayCleanup';
import { usePointInput } from './usePointInput';
import { useTask } from './useTask';

const CHART_WIDTH = 320;
const CHART_HEIGHT = 120;
const CHART_PAD = 8;
const COLOR = colors.amber;

const styles = StyleSheet.create({
	heights: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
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
	const { initial, nodes, config, setOverlay, setPicker, fitTo, onClose } = ctx;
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

	const otherPoint = key => points[key === 'a' ? 'b' : 'a'].point;
	// Typed text and shared links can still bring both points to one spot.
	const clash = tooCloseForSight(a, b);

	// A tap fills the point being picked, else the first empty one. With both set, only a tap on a node does anything: it replaces B.
	const slot = picking ?? (!a ? 'a' : !b ? 'b' : null);
	useMapPicker(setPicker, point => {
		const key = slot ?? 'b';
		if (tooCloseForSight(point, otherPoint(key))) return task.setError(t('terrain:errors.pointsTooClose'));

		points[key].assign(point);
		setPicking(null);
		return undefined;
	}, { node: true, map: slot !== null });

	useOverlayCleanup(setOverlay);

	useOnMount(() => {
		if (linked) fitTo(boundsOf([linked.a, linked.b]));
	});

	useEffect(() => {
		const list = [a && { ...a, label: 'A' }, b && { ...b, label: 'B' }].filter(Boolean);
		setOverlay(buildPathFeatures(list, { color: COLOR, labelFor: p => p.label, segmentLabels: false }));
	}, [a, b, setOverlay]);

	// Both points as the fields say now, or null with an explanation shown.
	const resolvePoints = () => {
		const resolved = [points.a.resolve(), points.b.resolve()];
		if (resolved.every(Boolean)) return resolved;

		task.setError(t('terrain:errors.selectBothPoints'));
		return null;
	};

	const analyze = () => {
		const resolved = resolvePoints();
		if (!resolved) return undefined;

		const [from, to] = resolved;
		if (haversineDistance(from, to) < LOS_MIN_DISTANCE_M) return task.setError(t('terrain:errors.pointsTooClose'));

		return task.run(async signal => {
			const samplePoints = sampleLine(from, to, LOS_SAMPLE_COUNT);
			const elevations = await getElevations(config.sefinekApi, samplePoints, { signal });

			setResult({ ...analyzeLineOfSight({ pointA: from, samplePoints, elevations, heightA: Number(heights.a) || 0, heightB: Number(heights.b) || 0 }), elevations });
			fitTo(boundsOf(resolved));
		}, t('common:elevation.failed'));
	};

	const sharePoints = () => {
		const resolved = resolvePoints();
		if (!resolved) return;

		if (tooCloseForSight(...resolved)) task.setError(t('terrain:errors.pointsTooClose'));
		else share(buildTerrainQuery(resolved, [heights.a, heights.b]));
	};

	const reset = () => {
		discardResult();
		setPicking(null);
		points.a.clear();
		points.b.clear();
	};

	const unavailable = !config?.features?.terrain || !config?.sefinekApi;

	const renderPoint = key => (
		<PointField
			input={points[key]}
			nodes={nodes}
			exclude={node => tooCloseForSight(pointFromNode(node), otherPoint(key))}
			label={key.toUpperCase()}
			placeholder={t('common:point.placeholder')}
			picking={picking === key}
			pickLabel={t('common:point.pickOnMap')}
			onSelect={() => setPicking(null)}
			onTogglePick={() => setPicking(picking === key ? null : key)}
		/>
	);

	const heightField = key => (
		<View style={styles.heightField}>
			<Field label={t(`terrain:antennaHeight.${key}`)} value={heights[key]} onChangeText={text => setHeights(current => ({ ...current, [key]: text }))} keyboardType="numeric" />
		</View>
	);

	const footer = unavailable ? null : (
		<>
			{(clash || task.error) && <ErrorText>{clash ? t('terrain:errors.pointsTooClose') : task.error}</ErrorText>}
			<ActionRow>
				<Button grow label={task.busy ? t('mobile:tools.computing') : t('terrain:analyze')} disabled={task.busy} onPress={analyze} />
				<Button grow variant="secondary" label={t('common:share')} disabled={!points.a.text || !points.b.text} onPress={sharePoints} />
				<Button variant="ghost" label={t('common:clear')} onPress={reset} />
			</ActionRow>
		</>
	);

	return (
		<ToolPanel icon="terrain" title={t('terrain:title')} onClose={onClose} footer={footer}>
			{unavailable ? <Hint>{t('common:toolUnavailable')}</Hint> : (
				<>
					{!(a && b) && <Hint>{t('mobile:tools.tapTerrain')}</Hint>}
					{renderPoint('a')}
					{renderPoint('b')}
					{result && (
						<>
							<View style={styles.stats}>
								<Stat label={t('terrain:result.distance')} value={formatDistance(result.total)} />
								<Stat label={t('terrain:result.lineOfSight')} value={result.obstructed ? t('terrain:result.blocked') : t('terrain:result.clear')} tone={result.obstructed ? 'bad' : 'good'} />
								<Stat label={t('terrain:result.smallestClearance')} value={`${Math.round(result.worstClearance)} m`} />
							</View>
							<ElevationProfile result={result} />
							<View style={styles.legend}>
								<Text style={styles.legendText}>A</Text>
								<Text style={styles.legendText}>B</Text>
							</View>
						</>
					)}
					<View style={styles.heights}>
						{heightField('a')}
						{heightField('b')}
					</View>
					<Hint>{t('mobile:tools.needsConnection')}</Hint>
					<ToolHelp>{t('terrain:desc')}</ToolHelp>
				</>
			)}
		</ToolPanel>
	);
};
