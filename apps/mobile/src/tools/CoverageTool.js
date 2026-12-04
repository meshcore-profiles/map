import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BANDWIDTHS, buildRayPoints, computeCoverage, COVERAGE_DEFAULTS, MAX_RANGE_M, parseCoverageForm, planCoverage, RESOLUTION_LABEL_KEYS, summarizeRanges } from '@meshcore-map/core/coverage';
import { DEFAULT_ELEVATION_SOURCE } from '@meshcore-map/core/elevation-providers';
import { destinationPoint, formatDistance } from '@meshcore-map/core/geo';
import { buildCoverageQuery } from '@meshcore-map/core/links';
import { findPreset } from '@meshcore-map/core/presets';
import { getElevations, useRadioPresets } from '../data/appConfig';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { Chip, ChipScroll } from '../ui/Chip';
import { Dropdown } from '../ui/Dropdown';
import { ErrorText, Field, Hint } from '../ui/Field';
import { ActionRow } from '../ui/Layout';
import { Heading, Stat } from '../ui/Section';
import { ToolPanel } from '../ui/ToolPanel';
import { colors, spacing, typography } from '../theme';
import { coverageTileFeatures } from './coverageTiles';
import { boundsOf, pointFeature } from './pathFeatures';
import { PointField } from './PointField';
import { pointFromLink } from './points';
import { useMapPicker } from './useMapPicker';
import { useOverlayCleanup } from './useOverlayCleanup';
import { usePointInput } from './usePointInput';
import { useTask } from './useTask';

const styles = StyleSheet.create({
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	gridField: { flexGrow: 1, flexBasis: '45%' },
	stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
	section: typography.action,
});

const COLOR_OPTICAL = colors.blue;
const COLOR_FRESNEL = colors.green;
// The inputs hold text.
const DEFAULTS = Object.fromEntries(Object.entries(COVERAGE_DEFAULTS).map(([key, value]) => [key, String(value)]));

// The form with the radio settings of a node or a preset; the values it lacks are kept.
const withRadio = (form, radio) => radio?.freq ? { ...form, freq: String(radio.freq), sf: String(radio.sf ?? form.sf), bw: String(radio.bw ?? form.bw) } : form;

// The form a shared link asks for, on top of the radio settings of the node at its point.
const linkedForm = (point, form) => {
	const merged = { ...withRadio(DEFAULTS, point.radio), ...form };
	return Object.hasOwn(RESOLUTION_LABEL_KEYS, merged.resolution) ? merged : { ...merged, resolution: DEFAULTS.resolution };
};

const polygon = (points, color, opacity) => ({
	type: 'Feature',
	geometry: { type: 'Polygon', coordinates: [[...points, points[0]].map(p => [p.lng, p.lat])] },
	properties: { kind: 'fill', color, opacity },
});

const originFeature = origin => pointFeature(origin, colors.amber, origin.label ?? '');

// Dashed circle at the link budget range, drawn only when the budget (not the 30 km cap) limits the coverage.
const budgetRing = (origin, rangeM) => ({
	type: 'Feature',
	geometry: { type: 'LineString', coordinates: Array.from({ length: 73 }, (_, i) => destinationPoint(origin, (i % 72) * 5, rangeM)).map(p => [p.lng, p.lat]) },
	properties: { kind: 'line', color: colors.textMuted, width: 1.5 },
});

const RangeStats = ({ title, stats }) => {
	const { t } = useI18n();

	return (
		<>
			<Text style={styles.section}>{title}</Text>
			<View style={styles.stats}>
				<Stat label={t('coverage:maxRangeLabel')} value={formatDistance(stats.max)} />
				<Stat label={t('coverage:avgRangeLabel')} value={formatDistance(stats.avg)} />
				<Stat label={t('coverage:minRangeLabel')} value={formatDistance(stats.min)} />
			</View>
		</>
	);
};

export const CoverageTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, config, elevationSource, coverageStyle, defaultRadio, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [linked] = useState(() => {
		if (!initial) return null;

		const point = pointFromLink(initial.origin, nodes);
		return { point, form: linkedForm(point, initial.form) };
	});
	const [form, setForm] = useState(linked?.form ?? DEFAULTS);
	const [picking, setPicking] = useState(false);
	const [progress, setProgress] = useState(null);
	const [summary, setSummary] = useState(null);
	const task = useTask();
	const share = useShareLink();
	const presets = useRadioPresets()?.filter(preset => preset.params.freq) ?? [];
	const defaultPreset = presets.find(preset => preset.name === defaultRadio);

	// A new origin makes the running computation and the drawn result obsolete.
	const origin = usePointInput(nodes, point => {
		task.cancel();
		setSummary(null);
		setOverlay(point ? [originFeature(point)] : null);
		setForm(current => withRadio(current, point?.radio));
	}, linked?.point);

	// The region's usual preset is filled in once the list arrives; a node chosen before that keeps its own settings.
	useEffect(() => {
		if (defaultPreset && !origin.point?.radio?.freq && !initial?.form.freq) setForm(current => withRadio(current, defaultPreset.params));
	}, [defaultPreset?.name]);

	useMapPicker(setPicker, picking, point => {
		origin.assign(point);
		setPicking(false);
	});

	useOverlayCleanup(setOverlay);

	useEffect(() => {
		if (!linked) return;

		setOverlay([originFeature(linked.point)]);
		fitTo(boundsOf([linked.point]));
	}, []);

	const setField = key => value => setForm(current => ({ ...current, [key]: value }));

	const compute = () => {
		const previous = origin.point;
		const point = origin.resolve();
		if (!point) return task.setError(t('coverage:selectPoint'));

		// A node typed just now brings its radio settings, which the state does not hold yet.
		const values = point === previous ? form : withRadio(form, point.radio);
		const { freqMHz, txHeight, rxHeight, margin } = parseCoverageForm(values);
		if (!freqMHz || freqMHz <= 0) return task.setError(t('coverage:invalidFrequency'));

		const { linkBudgetRangeM, searchRangeM, bearings, samplesPerRay } = planCoverage(values);
		setProgress(null);

		return task.run(async signal => {
			const elevations = await getElevations(config.sefinekApi, [point, ...buildRayPoints(point, bearings, samplesPerRay, searchRangeM)], {
				signal,
				onProgress: (current, total) => total > 1 && setProgress({ current, total }),
			});

			const rays = computeCoverage({ origin: point, elevations, bearings, samplesPerRay, searchRangeM, txHeight, rxHeight, freqMHz, margin, linkBudgetRangeM });
			const opticalRing = rays.map(ray => ray.opticalPoint);
			const tiles = coverageStyle === 'tiles';
			const layer = tiles
				? coverageTileFeatures({ origin: point, rayResults: rays, capM: searchRangeM, linkBudgetRangeM })
				: [polygon(opticalRing, COLOR_OPTICAL, 0.18), polygon(rays.map(ray => ray.fresnelPoint), COLOR_FRESNEL, 0.32)];

			setOverlay([...layer, ...(linkBudgetRangeM < MAX_RANGE_M ? [budgetRing(point, linkBudgetRangeM)] : []), originFeature(point)]);
			fitTo(boundsOf(opticalRing));
			setSummary({
				query: buildCoverageQuery(point, values),
				tiles,
				optical: summarizeRanges(rays.map(ray => ray.opticalRange), searchRangeM),
				fresnel: summarizeRanges(rays.map(ray => ray.fresnelRange), searchRangeM),
			});
		}, t('common:fetchElevationFailed'));
	};

	const reset = () => {
		task.cancel();
		setPicking(false);
		origin.clear();
		setSummary(null);
		setOverlay(null);
	};

	const unavailable = !config?.features?.coverage || !config?.sefinekApi;
	const blocked = unavailable ? 'common:toolUnavailable' : elevationSource !== DEFAULT_ELEVATION_SOURCE ? 'common:elevationSourceUnsupported' : null;
	const plan = planCoverage(form);
	const busyLabel = progress ? t('coverage:fetchingElevationProgress', progress) : t('common:fetchingElevation');

	const numberField = (key, label) => (
		<View style={styles.gridField}><Field label={label} value={form[key]} onChangeText={setField(key)} keyboardType="numeric" /></View>
	);

	return (
		<ToolPanel icon="coverage" title={t('coverage:title')} onClose={onClose}>
			{blocked ? <Hint>{t(blocked)}</Hint> : (
				<>
					{!origin.point && <Hint>{t('coverage:desc')}</Hint>}
					<Hint>{t('mobile:tools.needsConnection')}</Hint>
					<PointField
						value={origin.text}
						placeholder={t('common:nodeNamePlaceholder')}
						picking={picking}
						pickLabel={t('common:pickOnMap')}
						onChangeText={origin.setText}
						onEndEditing={origin.resolve}
						onTogglePick={() => setPicking(current => !current)}
					/>
					{presets.length > 0 && (
						<>
							<Heading>{t('coverage:preset')}</Heading>
							<Dropdown
								options={presets.map(preset => ({ value: preset.name, label: preset.name }))}
								value={findPreset(presets, { freq: Number(form.freq), sf: Number(form.sf), bw: Number(form.bw) })?.name ?? null}
								placeholder={t('coverage:presetCustom')}
								accessibilityLabel={t('coverage:preset')}
								onChange={name => setForm(current => withRadio(current, presets.find(preset => preset.name === name)?.params))}
							/>
						</>
					)}
					<View style={styles.grid}>
						{numberField('txHeight', t('coverage:txHeight'))}
						{numberField('rxHeight', t('coverage:rxHeight'))}
						{numberField('freq', t('coverage:frequency'))}
						{numberField('sf', t('coverage:spreadingFactor'))}
						{numberField('erp', t('coverage:erp'))}
						{numberField('margin', t('coverage:terrainMargin'))}
					</View>
					<Hint>{t('coverage:linkBudgetRange', { range: formatDistance(plan.linkBudgetRangeM) })}</Hint>
					<Heading>{t('coverage:bandwidth')}</Heading>
					<ChipScroll>
						{BANDWIDTHS.map(bw => <Chip key={bw} label={String(bw)} selected={Number(form.bw) === bw} onPress={() => setField('bw')(String(bw))} />)}
					</ChipScroll>
					<Heading>{t('coverage:resolution')}</Heading>
					<ChipScroll>
						{Object.keys(RESOLUTION_LABEL_KEYS).map(key => <Chip key={key} label={t(RESOLUTION_LABEL_KEYS[key])} selected={form.resolution === key} onPress={() => setField('resolution')(key)} />)}
					</ChipScroll>
					<Hint>{t('coverage:estimate', { points: plan.totalPoints })}</Hint>
					{task.error && <ErrorText>{task.error}</ErrorText>}
					<ActionRow>
						<Button grow label={task.busy ? busyLabel : t('coverage:compute')} disabled={task.busy} onPress={compute} />
						{summary && <Button grow variant="secondary" label={t('common:share')} onPress={() => share(summary.query)} />}
						<Button grow variant="ghost" label={t('common:clear')} onPress={reset} />
					</ActionRow>
					{summary && (
						<>
							{summary.tiles && <Hint>{t('coverage:legendChance')}</Hint>}
							<RangeStats title={t('coverage:fresnelCriterion')} stats={summary.fresnel} />
							<RangeStats title={t('coverage:opticalCriterion')} stats={summary.optical} />
						</>
					)}
				</>
			)}
		</ToolPanel>
	);
};
