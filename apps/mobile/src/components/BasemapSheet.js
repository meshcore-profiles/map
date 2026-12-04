import { StyleSheet, Text, View } from 'react-native';
import { BASEMAP_CATEGORIES, basemapItemState } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { useI18n } from '../i18n';
import { useOfflineAreas } from '../state/OfflineAreasContext';
import { useCacheUsage } from '../state/useCacheUsage';
import { colors, control, spacing, typography } from '../theme';
import { Badge } from '../ui/Badge';
import { Option } from '../ui/Choice';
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
	const info = tRaw('map:baseMapInfo');
	const { areas } = useOfflineAreas();
	const usage = useCacheUsage(visible, areas);
	const storedBytes = usage ? usage.browsed + areas.reduce((sum, area) => sum + area.bytes, 0) : 0;

	const stateOf = item => basemapItemState(item.name, view, view.failures);
	// A map that only lacks a key stays tappable: it leads to the place where one is entered.
	const needsKey = item => item.reason === 'key';

	// Each map says what to expect before tapping it: the usage limits, why it cannot be used, or why it failed.
	// The reason the wanted map was replaced is already in the note above the list.
	const describe = item => {
		if (item.disabled) return t(needsKey(item) ? 'mobile:basemap.needsKey' : 'mobile:basemap.noCache');
		if (stateOf(item).failed && !(view.usingFallback && item.name === view.wanted)) return view.describeFailure(item.name);

		return info?.[item.name] ?? '';
	};

	// What to expect without a connection; no mark where nothing can be promised either way.
	const connectionBadge = item => {
		if (item.reason === 'caching') return <Badge tone="warn" label={t('map:basemapUnavailable')} />;
		if (item.offline) return <Badge label={t('mobile:basemap.offline')} />;

		return item.onlineOnly ? <Badge tone="warn" label={t('mobile:basemap.onlineOnly')} /> : null;
	};

	// How much of the map is on the device; nothing to say about a map that cannot be used or is never stored.
	const stored = item => {
		if (!usage || item.disabled || item.onlineOnly) return null;

		const { browsed = 0, saved = 0 } = usage.byName[item.name] ?? {};
		if (browsed + saved === 0) return { text: t('mobile:basemap.nothingCached') };

		return { text: t(saved ? 'mobile:basemap.cachedWithAreas' : 'mobile:basemap.cachedSize', { size: toMegabytes(browsed + saved), areas: toMegabytes(saved) }), tone: 'good' };
	};

	const badges = item => (
		<>
			{needsKey(item) && <Badge tone="warn" label={t('map:basemapNeedsKeyShort')} />}
			{stateOf(item).failed && <Badge tone="warn" label={t('map:basemapUnavailable')} />}
			{connectionBadge(item)}
		</>
	);

	// The first entry follows the default, whichever map that is now.
	const defaultItem = basemaps.listed.find(item => item.name === view.defaultResolved);

	return (
		<Sheet visible={visible} title={t('map:changeMapLabel')} onClose={onClose}>
			<Touchable style={styles.offline} onPress={onOpenOffline}>
				<View style={styles.offlineText}>
					<Text style={styles.offlineTitle}>{t('mobile:offlineAreas.title')}</Text>
					<Hint>{usage ? t('mobile:basemap.offlineSummary', { size: toMegabytes(storedBytes), count: areas.length }) : t('mobile:basemap.offlineIntro')}</Hint>
				</View>
				<Icon name="chevron-right" size={20} color={colors.textMuted} />
			</Touchable>
			{defaultItem && <Option badge={badges(defaultItem)} label={`${t('map:defaultBasemap')} (${defaultItem.name})`} selected={view.followsDefault} onPress={() => onSelect(null)} />}
			{view.usingFallback && <Hint>{t('map:basemapUsing', { active: view.active, failed: view.wanted, reason: view.describeFailure(view.wanted) })}</Hint>}
			{BASEMAP_CATEGORIES.map(category => {
				const items = basemaps.listed.filter(item => item.category === category);
				if (!items.length) return null;

				return (
					<View key={category} style={styles.group}>
						<Heading>{t(`map:basemapCategories.${category}`)}</Heading>
						{items.map(item => {
							const { current, shownInstead } = stateOf(item);

							return <Option key={item.name} label={item.name} badge={badges(item)} marked={shownInstead} info={describe(item)} detail={stored(item)?.text} detailTone={stored(item)?.tone} disabled={item.disabled && !needsKey(item)} dimmed={item.disabled} selected={current} onPress={needsKey(item) ? onOpenKeys : () => onSelect(item.name)} />;
						})}
					</View>
				);
			})}
		</Sheet>
	);
};
