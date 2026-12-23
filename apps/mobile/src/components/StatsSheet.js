import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatTimeAgo, localDayRange, MS_PER_DAY, nodesInsertedBetween, nodesInsertedSince, STATS_PERIOD_DAYS } from '@meshcore-map/core/nodes';
import { Button } from '@mobile/ui/Button';
import { Icon } from '@mobile/ui/Icon';
import { Touchable } from '@mobile/ui/Touchable';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, control, MIN_TOUCH, spacing, tint, typography } from '../theme';
import { Chip, ChipRow } from '../ui/Chip';
import { Field } from '../ui/Field';
import { Sheet } from '../ui/Sheet';
import { useRememberedState } from '../ui/viewMemory';

const LIST_CHUNK = 30;

const styles = StyleSheet.create({
	chips: { flexDirection: 'row', gap: spacing.sm },
	chip: { ...control, flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.sm, backgroundColor: colors.chip },
	chipLabel: typography.mono,
	chipValue: typography.display,
	row: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
	rowText: { flex: 1 },
	name: typography.body,
	ago: typography.secondary,
	range: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	rangeField: { flex: 1 },
	empty: { ...typography.secondary, paddingVertical: spacing.md },
});

export const StatsSheet = ({ onClose, nodes, repeaters, onSelectNode, onShowOnMap }) => {
	const { formatNumber, t } = useI18n();
	const { accentBright } = useTheme();
	const [period, setPeriod] = useRememberedState('stats.period', '24h');
	const [range, setRange] = useRememberedState('stats.range', { from: '', to: '' });
	const [paging, setPaging] = useRememberedState('stats.paging', { list: null, count: LIST_CHUNK });

	const counts = useMemo(() => Object.fromEntries(Object.entries(STATS_PERIOD_DAYS).map(([key, days]) => [key, nodesInsertedSince(nodes, days).length])), [nodes]);
	const recent = useMemo(() => nodesInsertedBetween(repeaters, period === 'custom' ? localDayRange(range.from, range.to) : { from: Date.now() - STATS_PERIOD_DAYS[period] * MS_PER_DAY }), [repeaters, period, range]);

	// The count belongs to the period or range it was raised for: a new one starts from the first chunk again.
	const list = period === 'custom' ? `${range.from}/${range.to}` : period;
	const shown = paging.list === list ? paging.count : LIST_CHUNK;

	const ago = date => formatTimeAgo(date.getTime(), t);

	return (
		<Sheet memoryKey="stats" title={t('stats:title')} onClose={onClose} footer={<Button variant="secondary" label={t('stats:showOnMap')} disabled={!recent.length} onPress={() => onShowOnMap(recent)} />}>
			<View style={styles.chips}>
				{Object.keys(STATS_PERIOD_DAYS).map(key => (
					<Touchable
						haptic={null}
						key={key}
						style={[styles.chip, period === key && tint(accentBright)]}
						onPress={() => setPeriod(key)}
						accessibilityState={{ selected: period === key }}
					>
						<Text style={styles.chipLabel}>{key}</Text>
						<Text style={[styles.chipValue, { color: accentBright }]}>{formatNumber(counts[key] ?? 0)}</Text>
					</Touchable>
				))}
			</View>
			<ChipRow>
				<Chip label={t('stats:range.custom')} selected={period === 'custom'} onPress={() => setPeriod(period === 'custom' ? '24h' : 'custom')} />
			</ChipRow>
			{period === 'custom' && (
				<View style={styles.range}>
					<View style={styles.rangeField}><Field value={range.from} onChangeText={from => setRange(current => ({ ...current, from }))} placeholder="YYYY-MM-DD" maxLength={10} accessibilityLabel={t('stats:range.fromAriaLabel')} /></View>
					<View style={styles.rangeField}><Field value={range.to} onChangeText={to => setRange(current => ({ ...current, to }))} placeholder="YYYY-MM-DD" maxLength={10} accessibilityLabel={t('stats:range.toAriaLabel')} /></View>
				</View>
			)}
			{recent.length === 0 && <Text style={styles.empty}>{t('stats:noRepeatersInPeriod')}</Text>}
			{recent.slice(0, shown).map(node => (
				<Touchable haptic={null} key={node.public_key} style={styles.row} onPress={() => onSelectNode(node)}>
					<Icon name="repeater-plain" size={26} color={colors.textMuted} />
					<View style={styles.rowText}>
						<Text style={styles.name} numberOfLines={1}>{node.adv_name}</Text>
						<Text style={styles.ago}>{ago(node.insertDate)}</Text>
					</View>
				</Touchable>
			))}
			{recent.length > shown && <Button variant="secondary" label={t('stats:showMore', { count: Math.min(LIST_CHUNK, recent.length - shown) })} onPress={() => setPaging({ list, count: shown + LIST_CHUNK })} />}
		</Sheet>
	);
};
