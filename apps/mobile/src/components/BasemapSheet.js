import { StyleSheet, Text, View } from 'react-native';
import { BASEMAP_CATEGORIES, basemapItemState } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { useI18n } from '../i18n';
import { useOfflineAreas } from '../state/OfflineAreasContext';
import { useCacheUsage } from '../state/useCacheUsage';
import { colors, control, spacing, typography } from '../theme';
import { Badge } from '../ui/Badge';
import { Option, SwitchRow } from '../ui/Choice';
import { Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Heading } from '../ui/Section';
import { Sheet } from '../ui/Sheet';
import { Touchable } from '../ui/Touchable';

const styles = StyleSheet.create({
	group: { gap: spacing.sm },
	offline: { ...control, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, backgroundColor: colors.bg },
	offlineText: { flex: 1, gap: 2 },
	offlineTitle: typography.label,
});

export const BasemapSheet = ({ visible, onClose, basemaps, view, onSelect, onOpenOffline, onOpenKeys }) => {
	const { t, tRaw } = useI18n();
	const info = tRaw('mobile:basemap.info');
	const { areas } = useOfflineAreas();
	const usage = useCacheUsage(visible, areas);
	const storedBytes = usage ? usage.browsed + areas.reduce((sum, area) => sum + area.bytes, 0) : 0;

	// A map that only lacks a key stays tappable: it leads to the place where one is entered.
	const needsKey = item => item.disabled;

	// One mark per map, the most pressing one. No mark: viewed tiles may stay on the device, but use without a connection is not promised.
	const badge = (item, failed) => {
		if (needsKey(item)) return <Badge tone="warn" label={t('map:basemapNeedsKeyShort')} />;
		if (failed) return <Badge tone="warn" label={t('map:basemapUnavailable')} />;
		if (item.offline) return <Badge label={t('mobile:basemap.offline')} />;

		return item.onlineOnly ? <Badge tone="neutral" label={t('mobile:basemap.onlineOnly')} /> : null;
	};

	// How much of the map is on the device; nothing to say about a map that cannot be used yet or is never stored.
	const stored = item => {
		if (!usage || item.disabled || item.onlineOnly) return null;

		const { browsed = 0, saved = 0 } = usage.byName[item.name] ?? {};
		if (browsed + saved === 0) return { text: t('mobile:basemap.nothingCached') };

		return { text: t(saved ? 'mobile:basemap.cachedWithAreas' : 'mobile:basemap.cachedSize', { size: toMegabytes(browsed + saved), areas: toMegabytes(saved) }), tone: 'good' };
	};

	const choose = name => {
		onSelect(name);
		onClose();
	};

	const option = item => {
		const { failed, shownInstead } = basemapItemState(item.name, view, view.failures);
		// Following the default, the default map is the selected one.
		const selected = item.name === view.wanted;
		// Why the wanted map was replaced is already said above the list.
		const description = failed && !(view.usingFallback && selected) ? view.describeFailure(item.name) : info?.[item.name];
		const detail = stored(item);

		return (
			<Option
				key={item.name}
				label={item.name}
				badge={badge(item, failed)}
				info={description}
				detail={detail?.text}
				detailTone={detail?.tone}
				selected={selected}
				marked={shownInstead}
				dimmed={needsKey(item)}
				onPress={needsKey(item) ? onOpenKeys : () => choose(item.name)}
			/>
		);
	};

	return (
		<Sheet visible={visible} title={t('map:changeMapLabel')} onClose={onClose}>
			{/* Turning it off keeps the wanted map, never a replacement shown only because that one failed. */}
			<SwitchRow label={t('mobile:basemap.followDefault')} description={basemaps.defaultName} value={view.followsDefault} onValueChange={follow => onSelect(follow ? null : view.wanted)} />
			{view.usingFallback && <Hint>{t('map:basemapUsing', { active: view.active, failed: view.wanted, reason: view.describeFailure(view.wanted) })}</Hint>}
			{BASEMAP_CATEGORIES.map(category => {
				const items = basemaps.listed.filter(item => item.category === category);
				if (!items.length) return null;

				return (
					<View key={category} style={styles.group} accessibilityRole="radiogroup">
						<Heading>{t(`map:basemapCategories.${category}`)}</Heading>
						{items.map(option)}
					</View>
				);
			})}
			<Touchable style={styles.offline} onPress={onOpenOffline}>
				<View style={styles.offlineText}>
					<Text style={styles.offlineTitle}>{t('mobile:offlineAreas.title')}</Text>
					<Hint>{usage ? t('mobile:basemap.offlineSummary', { size: toMegabytes(storedBytes), count: areas.length }) : t('mobile:basemap.offlineIntro')}</Hint>
				</View>
				<Icon name="chevron-right" size={20} color={colors.textMuted} />
			</Touchable>
		</Sheet>
	);
};
