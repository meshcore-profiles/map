import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BANDWIDTHS, buildRayPoints, computeCoverage, COVERAGE_DEFAULTS, MAX_RANGE_M, parseCoverageForm, planCoverage, RESOLUTION_LABEL_KEYS, summarizeRanges } from '@meshcore-map/core/coverage';
import { destinationPoint, formatDistance } from '@meshcore-map/core/geo';
import { buildCoverageQuery } from '@meshcore-map/core/links';
import { pointFromLink } from '@meshcore-map/core/points';
import { findPreset } from '@meshcore-map/core/presets';
import { getElevations } from '../data/appConfig';
import { useRadioPresets } from '../data/radioPresets';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { Chip, ChipRow } from '../ui/Chip';
import { SegmentedControl } from '../ui/Choice';
import { Dropdown } from '../ui/Dropdown';
import { ErrorText, Field, Hint } from '../ui/Field';
import { ActionRow } from '../ui/Layout';
import { Collapsible, Heading } from '../ui/Section';
import { ToolPanel } from '../ui/ToolPanel';
import { colors, spacing } from '../theme';
import { CoverageResults } from './CoverageResults';
import { coverageTileFeatures } from './coverageTiles';
import { boundsOf, pointFeature } from './pathFeatures';
import { PointField } from './PointField';
import { ToolHelp } from './ToolHelp';
import { useMapPicker } from './useMapPicker';
import { useOnMount } from './useOnMount';
import { useOverlayCleanup } from './useOverlayCleanup';
import { usePointInput } from './usePointInput';
import { useTask } from './useTask';

const styles = StyleSheet.create({
	// Aligned to the bottom, so the inputs of a row stay level when one label takes two lines.
	grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: spacing.sm },
	gridField: { flexGrow: 1, flexBasis: '45%' },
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

export const CoverageTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, config, coverageStyle, defaultRadio, setOverlay, setPicker, fitTo, onClose } = ctx;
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
	const fillDefaultPreset = useEffectEvent(() => {
		if (defaultPreset && !origin.point?.radio?.freq && !initial?.form.freq) setForm(current => withRadio(current, defaultPreset.params));
	});

	useEffect(() => {
		fillDefaultPreset();
	}, [defaultPreset?.name]);

	// A tap on a node always sets the origin; a tap elsewhere only while there is none or one is being picked.
	useMapPicker(setPicker, point => {
		origin.assign(point);
		setPicking(false);
	}, { node: true, map: picking || !origin.point });

	useOverlayCleanup(setOverlay);

	useOnMount(() => {
		if (!linked) return;

		setOverlay([originFeature(linked.point)]);
		fitTo(boundsOf([linked.point]));
	});

	const setField = key => value => setForm(current => ({ ...current, [key]: value }));

	const compute = () => {
		const previous = origin.point;
		const point = origin.resolve();
		if (!point) return task.setError(t('coverage:errors.selectPoint'));

		// A node typed just now brings its radio settings, which the state does not hold yet.
		const values = point === previous ? form : withRadio(form, point.radio);
		const { freqMHz, txHeight, rxHeight, margin } = parseCoverageForm(values);
		if (!freqMHz || freqMHz <= 0) return task.setError(t('coverage:errors.invalidFrequency'));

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
		}, t('common:elevation.failed'));
	};

	const reset = () => {
		task.cancel();
		setPicking(false);
		origin.clear();
		setSummary(null);
		setOverlay(null);
	};

	const unavailable = !config?.features?.coverage || !config?.sefinekApi;
	const plan = planCoverage(form);
	const busyLabel = progress ? t('mobile:tools.computingProgress', progress) : t('mobile:tools.computing');

	const numberField = (key, label) => (
		<View style={styles.gridField}><Field label={label} value={form[key]} onChangeText={setField(key)} keyboardType="numeric" /></View>
	);

	const footer = unavailable ? null : (
		<>
			{task.error && <ErrorText>{task.error}</ErrorText>}
			<ActionRow>
				<Button grow label={task.busy ? busyLabel : t('coverage:compute')} disabled={task.busy} onPress={compute} />
				{summary && <Button grow variant="secondary" label={t('common:share')} onPress={() => share(summary.query)} />}
				<Button variant="ghost" label={t('common:clear')} onPress={reset} />
			</ActionRow>
		</>
	);

	return (
		<ToolPanel icon="coverage" title={t('coverage:title')} onClose={onClose} footer={footer}>
			{unavailable ? <Hint>{t('common:toolUnavailable')}</Hint> : (
				<>
					{!origin.point && <Hint>{t('mobile:tools.tapCoverage')}</Hint>}
					<PointField
						value={origin.text}
						placeholder={t('common:point.placeholder')}
						picking={picking}
						pickLabel={t('common:point.pickOnMap')}
						onChangeText={origin.setText}
						onEndEditing={origin.resolve}
						onTogglePick={() => setPicking(current => !current)}
					/>
					{summary && (
						<>
							{summary.tiles && <Hint>{t('coverage:legendChance')}</Hint>}
							<CoverageResults rows={[
								{ id: 'fresnel', stats: summary.fresnel, color: summary.tiles ? null : COLOR_FRESNEL },
								{ id: 'optical', stats: summary.optical, color: summary.tiles ? null : COLOR_OPTICAL },
							]} />
						</>
					)}
					{presets.length > 0 && (
						<>
							<Heading>{t('coverage:preset.label')}</Heading>
							<Dropdown
								options={presets.map(preset => ({ value: preset.name, label: preset.name }))}
								value={findPreset(presets, { freq: Number(form.freq), sf: Number(form.sf), bw: Number(form.bw) })?.name ?? null}
								placeholder={t('coverage:preset.custom')}
								accessibilityLabel={t('coverage:preset.label')}
								onChange={name => setForm(current => withRadio(current, presets.find(preset => preset.name === name)?.params))}
							/>
						</>
					)}
					<View style={styles.grid}>
						{numberField('txHeight', t('coverage:txHeight'))}
						{numberField('rxHeight', t('coverage:rxHeight'))}
					</View>
					<Collapsible title={t('mobile:tools.parameters')} summary={`${form.freq || '-'} MHz · SF${form.sf} · ${form.bw} kHz`}>
						<View style={styles.grid}>
							{numberField('freq', t('coverage:frequency'))}
							{numberField('sf', t('coverage:spreadingFactor'))}
							{numberField('erp', t('coverage:erp.label'))}
							{numberField('margin', t('coverage:terrainMargin.label'))}
						</View>
						<Heading>{t('coverage:bandwidth')}</Heading>
						<ChipRow>
							{BANDWIDTHS.map(bw => <Chip key={bw} label={String(bw)} selected={Number(form.bw) === bw} onPress={() => setField('bw')(String(bw))} />)}
						</ChipRow>
						<Heading>{t('coverage:resolution.label')}</Heading>
						<SegmentedControl value={form.resolution} onChange={setField('resolution')} options={Object.keys(RESOLUTION_LABEL_KEYS).map(key => ({ value: key, label: t(`mobile:tools.resolution.${key}`) }))} />
						<Hint>{t('mobile:tools.resolutionInfo', { bearings: plan.bearings, points: plan.totalPoints })}</Hint>
						{plan.linkBudgetRangeM < MAX_RANGE_M && <Hint>{t('coverage:linkBudgetRange', { range: formatDistance(plan.linkBudgetRangeM) })}</Hint>}
					</Collapsible>
					<Hint>{t('mobile:tools.needsConnection')}</Hint>
					<ToolHelp>{t('coverage:desc')}</ToolHelp>
				</>
			)}
		</ToolPanel>
	);
};
