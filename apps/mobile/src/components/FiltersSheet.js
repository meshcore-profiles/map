import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NODE_TYPE_COLORS } from '@meshcore-map/core/colors';
import { buildFilterParams } from '@meshcore-map/core/filter-share';
import { CLUSTERING_ZOOM, collectFilteredNodes, createDefaultFilters, MS_PER_DAY, NODE_TYPES, NODE_TYPE_KEYS, parseDay } from '@meshcore-map/core/nodes';
import { compareRadioValues, isRadioValueSelected, RADIO_FILTER_KEYS, updateRadioSelection } from '@meshcore-map/core/radio-filter-utils';
import { Button } from '@mobile/ui/Button';
import { Icon } from '@mobile/ui/Icon';
import { Touchable } from '@mobile/ui/Touchable';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { useShareLink } from '../state/useShareLink';
import { useTheme } from '../state/ThemeContext';
import { NODE_TYPE_ICONS, spacing, typography } from '../theme';
import { Chip, ChipRow } from '../ui/Chip';
import { Stepper } from '../ui/Choice';
import { Field, Hint } from '../ui/Field';
import { ActionRow } from '../ui/Layout';
import { Collapsible, Divider, Heading } from '../ui/Section';
import { Sheet } from '../ui/Sheet';

const styles = StyleSheet.create({
	top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
	summary: { ...typography.secondary, flex: 1 },
	link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: spacing.xs },
	linkText: typography.action,
	section: { gap: spacing.sm },
	bulk: { flexDirection: 'row', gap: spacing.lg },
	bulkText: { ...typography.action, paddingVertical: spacing.xs },
	zoomRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
	zoomLabel: { ...typography.label, flex: 1 },
});

const DAY_PRESETS = [0, 1, 7, 30, 90];

const toDateString = days => (days ? new Date(Date.now() - days * MS_PER_DAY).toISOString().slice(0, 10) : '');

const DateFilter = ({ id, label, value, onChange }) => {
	const { t } = useI18n();
	const [text, setText] = useState(value);

	useEffect(() => setText(value), [value]);

	const edit = next => {
		setText(next);
		if (next === '' || !Number.isNaN(parseDay(next))) onChange(next);
	};

	return (
		<Collapsible id={id} title={label} summary={value || t('mobile:filters.anyTime')}>
			<ChipRow>
				{DAY_PRESETS.map(days => (
					<Chip
						key={days}
						label={days === 0 ? t('mobile:filters.anyTime') : t('mobile:filters.lastDays', { count: days })}
						selected={value === toDateString(days)}
						onPress={() => onChange(toDateString(days))}
					/>
				))}
			</ChipRow>
			<Field value={text} onChangeText={edit} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} accessibilityLabel={label} />
		</Collapsible>
	);
};

const RadioGroup = ({ id, title, values, shown, selection, search, hint, onToggle, onSelectAll, onSelectNone }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const selected = values.filter(value => isRadioValueSelected(selection, value)).length;
	const summary = selected === values.length ? t('filters:radio.selectAll') : selected === 0 ? t('filters:radio.selectNone') : `${selected}/${values.length}`;

	return (
		<Collapsible id={id} title={title} summary={summary}>
			<View style={styles.bulk}>
				<Touchable haptic={null} onPress={onSelectAll} disabled={selected === values.length} hitSlop={6}>
					<Text style={[styles.bulkText, { color: accentBright, opacity: selected === values.length ? 0.4 : 1 }]}>{t('filters:radio.selectAll')}</Text>
				</Touchable>
				<Touchable haptic={null} onPress={onSelectNone} disabled={selected === 0} hitSlop={6}>
					<Text style={[styles.bulkText, { color: accentBright, opacity: selected === 0 ? 0.4 : 1 }]}>{t('filters:radio.selectNone')}</Text>
				</Touchable>
			</View>
			{search}
			{shown.length === 0 && values.length > 0 ? <Hint>{t('filters:radio.noFrequencies')}</Hint> : (
				<ChipRow>
					{shown.map(value => (
						<Chip key={value} label={value === 'unknown' ? t('filters:radio.unknown') : value} selected={isRadioValueSelected(selection, value)} onPress={() => onToggle(value)} />
					))}
				</ChipRow>
			)}
			{hint}
		</Collapsible>
	);
};

// Filters are edited on a draft copy; the match count updates live and settings change only on "Apply".
export const FiltersSheet = ({ filters, byType, radioOptions, total, onApply, onClose }) => {
	const { formatNumber, t } = useI18n();
	const share = useShareLink();
	const { accentBright } = useTheme();
	const { settings } = useSettings();
	const [draft, setDraft] = useState(filters);
	const [freqQuery, setFreqQuery] = useState('');

	// Counting goes over the whole node set, so it follows the draft without holding up the tap that changed it.
	const { nodeFilter: types, radioFilters: radio, fromDate: updatedSince, fromInsertDate: addedSince } = useDeferredValue(draft);
	const radioValues = useMemo(() => Object.fromEntries(RADIO_FILTER_KEYS.map(key => [key, [...radioOptions[key] ?? []].sort(compareRadioValues)])), [radioOptions]);
	const matching = useMemo(() => collectFilteredNodes({ nodeFilter: types, radioFilters: radio, fromDate: updatedSince, fromInsertDate: addedSince }, byType).length, [types, radio, updatedSince, addedSince, byType]);

	const toggleType = type => setDraft(current => ({
		...current,
		nodeFilter: current.nodeFilter.includes(type) ? current.nodeFilter.filter(item => item !== type) : [...current.nodeFilter, type],
	}));

	const toggleRadio = (key, value) => setDraft(current => {
		const available = radioOptions[key] ?? new Set();
		const selected = isRadioValueSelected(current.radioFilters[key], value);
		return { ...current, radioFilters: { ...current.radioFilters, [key]: updateRadioSelection(current.radioFilters[key], available, value, !selected) } };
	});

	const setRadio = (key, selection) => setDraft(current => ({ ...current, radioFilters: { ...current.radioFilters, [key]: selection } }));

	const copyLink = () => share(buildFilterParams({ ...draft, region: settings.region }, { includeRegion: true }), t('filters:share.copied'));

	const searchFrequencies = values => {
		const query = freqQuery.trim();
		return query ? values.filter(value => value.includes(query)) : values;
	};

	return (
		<Sheet
			memoryKey="filters"
			title={t('filters:title')}
			onClose={onClose}
			footer={(
				<ActionRow>
					<Button grow variant="ghost" label={t('filters:reset')} onPress={() => setDraft({ ...createDefaultFilters(), clusteringZoom: draft.clusteringZoom })} />
					<Button grow label={t('filters:apply')} onPress={() => onApply(draft)} />
				</ActionRow>
			)}
		>
			<View style={styles.top}>
				<Text style={styles.summary}>{t('filters:summary', { count: total, matching: formatNumber(matching), total: formatNumber(total) })}</Text>
				<Touchable haptic={null} style={styles.link} onPress={copyLink} hitSlop={8} accessibilityLabel={t('filters:share.tooltip')}>
					<Icon name="share" size={16} color={accentBright} />
					<Text style={[styles.linkText, { color: accentBright }]}>{t('common:share')}</Text>
				</Touchable>
			</View>

			<View style={styles.section}>
				<Heading>{t('filters:nodeTypes.title')}</Heading>
				<ChipRow>
					{NODE_TYPES.map(type => (
						<Chip key={type} icon={NODE_TYPE_ICONS[type]} label={t(`node:types.${NODE_TYPE_KEYS[type]}`)} color={NODE_TYPE_COLORS[type]} selected={draft.nodeFilter.includes(type)} onPress={() => toggleType(type)} />
					))}
				</ChipRow>
			</View>

			<Divider />
			<View style={styles.section}>
				<Heading>{t('filters:radio.title')}</Heading>
				{RADIO_FILTER_KEYS.map(key => {
					const values = radioValues[key];
					const isFreq = key === 'freq';

					return (
						<RadioGroup
							key={key}
							id={`filters.radio.${key}`}
							title={t(`filters:radio.${key}`)}
							values={values}
							shown={isFreq ? searchFrequencies(values) : values}
							selection={draft.radioFilters[key]}
							search={isFreq ? <Field value={freqQuery} onChangeText={setFreqQuery} placeholder={t('filters:radio.searchFrequency')} keyboardType="numeric" accessibilityLabel={t('filters:radio.searchFrequency')} /> : null}
							hint={isFreq ? <Hint>{t('filters:radio.unknownHint')}</Hint> : null}
							onToggle={value => toggleRadio(key, value)}
							onSelectAll={() => setRadio(key, null)}
							onSelectNone={() => setRadio(key, [])}
						/>
					);
				})}
			</View>

			<Divider />
			<View style={styles.section}>
				<Heading>{t('filters:dates.title')}</Heading>
				<DateFilter id="filters.updatedAfter" label={t('filters:dates.updatedAfter')} value={draft.fromDate} onChange={fromDate => setDraft(current => ({ ...current, fromDate }))} />
				<DateFilter id="filters.addedAfter" label={t('filters:dates.addedAfter')} value={draft.fromInsertDate} onChange={fromInsertDate => setDraft(current => ({ ...current, fromInsertDate }))} />
			</View>

			<Divider />
			<View style={styles.zoomRow}>
				<Text style={styles.zoomLabel}>{t('filters:map.clusteringZoom')}</Text>
				<Stepper label={t('filters:map.clusteringZoom')} min={CLUSTERING_ZOOM.min} max={CLUSTERING_ZOOM.max} value={draft.clusteringZoom} onChange={clusteringZoom => setDraft(current => ({ ...current, clusteringZoom }))} />
			</View>
		</Sheet>
	);
};
