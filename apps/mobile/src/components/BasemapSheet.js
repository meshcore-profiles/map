import { StyleSheet, View } from 'react-native';
import { BASEMAP_CATEGORIES, basemapItemState } from '@meshcore-map/core/basemaps';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Option } from '../ui/Choice';
import { Hint } from '../ui/Field';
import { Heading } from '../ui/Section';
import { Sheet } from '../ui/Sheet';

const styles = StyleSheet.create({
	group: { gap: spacing.sm },
});

export const BasemapSheet = ({ visible, onClose, basemaps, view, onSelect, onOpenOffline, onOpenKeys }) => {
	const { t, tRaw } = useI18n();
	const info = tRaw('map:baseMapInfo');

	const stateOf = item => basemapItemState(item.name, view, view.failures);
	// A map that only lacks a key stays tappable: it leads to the place where one is entered.
	const needsKey = item => item.reason === 'key';

	// Each map says what to expect before tapping it: the usage limits, why it cannot be used, or why it failed.
	// The reason the wanted map was replaced is already in the note above the list.
	const describe = item => {
		if (item.disabled) return t(needsKey(item) ? 'map:basemapNeedsKey' : 'mobile:basemap.noCache');
		if (stateOf(item).failed && !(view.usingFallback && item.name === view.wanted)) return view.describeFailure(item.name);

		return info?.[item.name] ?? '';
	};

	// What to expect without a connection; no mark where nothing can be promised either way.
	const connectionBadge = item => {
		if (item.disabled) return null;
		if (item.offline) return <Badge label={t('mobile:basemap.offline')} />;

		return item.onlineOnly ? <Badge tone="warn" label={t('mobile:basemap.onlineOnly')} /> : null;
	};

	const badges = item => (
		<>
			{needsKey(item) && <Badge tone="warn" label={t('map:basemapNeedsKeyShort')} />}
			{stateOf(item).failed && <Badge tone="warn" label={t('map:basemapUnavailable')} />}
			{connectionBadge(item)}
			<Badge tone="neutral" label={t(`map:basemapTypes.${item.group}`)} />
		</>
	);

	// The first entry follows the default, whichever map that is now.
	const defaultItem = basemaps.listed.find(item => item.name === view.defaultResolved);

	return (
		<Sheet visible={visible} title={t('map:changeMapLabel')} onClose={onClose}>
			<Hint>{t('mobile:basemap.offlineHint')}</Hint>
			<Button variant="secondary" label={t('mobile:offlineAreas.title')} onPress={onOpenOffline} />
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

							return <Option key={item.name} label={item.name} badge={badges(item)} marked={shownInstead} info={describe(item)} disabled={item.disabled && !needsKey(item)} dimmed={item.disabled} selected={current} onPress={needsKey(item) ? onOpenKeys : () => onSelect(item.name)} />;
						})}
					</View>
				);
			})}
		</Sheet>
	);
};
