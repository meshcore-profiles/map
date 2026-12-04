import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatTimeAgo, localDayRange, MS_PER_DAY, nodesInsertedBetween, nodesInsertedSince, STATS_PERIOD_DAYS } from '@meshcore-map/core/nodes';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, control, MIN_TOUCH, spacing, tint, typography } from '../theme';
import { Button } from '../ui/Button';
import { Chip, ChipRow } from '../ui/Chip';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';

const LIST_CHUNK = 30;

const styles = StyleSheet.create({
	chips: { flexDirection: 'row', gap: spacing.sm },
	chip: { ...control, flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.sm, backgroundColor: colors.chip },
	chipLabel: typography.mono,
	chipValue: typography.display,
	row: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
	rowText: { flex: 1 },
	name: typography.body,
	ago: typography.caption,
	range: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	rangeField: { flex: 1 },
	empty: { ...typography.secondary, paddingVertical: spacing.md },
});

export const StatsSheet = ({ visible, onClose, nodes, repeaters, onSelectNode, onShowOnMap }) => {
	const { formatNumber, t, tRaw, plural } = useI18n();
	const { accentBright } = useTheme();
	const [period, setPeriod] = useState('24h');
	const [range, setRange] = useState({ from: '', to: '' });
	const [shown, setShown] = useState(LIST_CHUNK);

	const counts = useMemo(() => (visible ? Object.fromEntries(Object.entries(STATS_PERIOD_DAYS).map(([key, days]) => [key, nodesInsertedSince(nodes, days).length])) : {}), [visible, nodes]);
	const recent = useMemo(() => {
		if (!visible) return [];

		return nodesInsertedBetween(repeaters, period === 'custom' ? localDayRange(range.from, range.to) : { from: Date.now() - STATS_PERIOD_DAYS[period] * MS_PER_DAY });
	}, [visible, repeaters, period, range]);

	// A new period or range starts the list from the top again.
	useEffect(() => setShown(LIST_CHUNK), [period, range, visible]);

	const ago = date => formatTimeAgo(date.getTime(), { t, tRaw, plural });

	return (
		<Sheet visible={visible} title={t('stats:title')} onClose={onClose} footer={<Button variant="secondary" label={t('stats:showOnMap')} disabled={!recent.length} onPress={() => onShowOnMap(recent)} />}>
			<View style={styles.chips}>
				{Object.keys(STATS_PERIOD_DAYS).map(key => (
					<Pressable
						key={key}
						style={[styles.chip, period === key && tint(accentBright)]}
						onPress={() => setPeriod(key)}
						accessibilityRole="button"
						accessibilityState={{ selected: period === key }}
					>
						<Text style={styles.chipLabel}>{key}</Text>
						<Text style={[styles.chipValue, { color: accentBright }]}>{formatNumber(counts[key] ?? 0)}</Text>
					</Pressable>
				))}
			</View>
			<ChipRow>
				<Chip label={t('stats:range')} selected={period === 'custom'} onPress={() => setPeriod(period === 'custom' ? '24h' : 'custom')} />
			</ChipRow>
			{period === 'custom' && (
				<View style={styles.range}>
					<View style={styles.rangeField}><Field value={range.from} onChangeText={from => setRange(current => ({ ...current, from }))} placeholder="YYYY-MM-DD" maxLength={10} accessibilityLabel={t('stats:fromDateAria')} /></View>
					<View style={styles.rangeField}><Field value={range.to} onChangeText={to => setRange(current => ({ ...current, to }))} placeholder="YYYY-MM-DD" maxLength={10} accessibilityLabel={t('stats:toDateAria')} /></View>
				</View>
			)}
			{recent.length === 0 && <Text style={styles.empty}>{t('stats:noRepeatersInPeriod')}</Text>}
			{recent.slice(0, shown).map(node => (
				<Pressable key={node.public_key} style={styles.row} onPress={() => onSelectNode(node)} accessibilityRole="button">
					<Icon name="repeater-plain" size={26} color={colors.textMuted} />
					<View style={styles.rowText}>
						<Text style={styles.name} numberOfLines={1}>{node.adv_name}</Text>
						<Text style={styles.ago}>{ago(node.insertDate)}</Text>
					</View>
				</Pressable>
			))}
			{recent.length > shown && <Button variant="secondary" label={t('stats:showMore', { count: Math.min(LIST_CHUNK, recent.length - shown) })} onPress={() => setShown(current => current + LIST_CHUNK)} />}
		</Sheet>
	);
};
