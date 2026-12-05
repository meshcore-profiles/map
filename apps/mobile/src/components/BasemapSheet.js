import { StyleSheet, Text, View } from 'react-native';
import { BASEMAP_CATEGORIES, basemapItemState } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { useI18n } from '../i18n';
import { useOfflineAreas } from '../state/OfflineAreasContext';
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
	const info = tRaw('mobile:basemap.info');
	const { areas } = useOfflineAreas();
	const areaBytes = areas.reduce((sum, area) => sum + area.bytes, 0);

	// A map that only lacks a key stays tappable: it leads to the place where one is entered.
	const needsKey = item => item.disabled;

	// Every map says how it does without a connection. Viewed tiles of the middle kind may stay on the device, but use without a connection is not promised.
	const offlineBadge = item => {
		if (item.offline) return <Badge label={t('mobile:basemap.offline')} />;

		return <Badge tone="neutral" label={t(item.onlineOnly ? 'mobile:basemap.onlineOnly' : 'mobile:basemap.offlineUnsure')} />;
	};

	const problemBadge = (item, failed) => {
		if (needsKey(item)) return <Badge tone="warn" label={t('map:basemapNeedsKeyShort')} />;

		return failed ? <Badge tone="warn" label={t('map:basemapUnavailable')} /> : null;
	};

	// Picking the default map goes back to following the default.
	const choose = name => {
		onSelect(name === basemaps.defaultName ? null : name);
		onClose();
	};

	const option = item => {
		const { failed, shownInstead } = basemapItemState(item.name, view, view.failures);
		// Following the default, the default map is the selected one.
		const selected = item.name === view.wanted;
		// Why the wanted map was replaced is already said above the list.
		const description = failed && !(view.usingFallback && selected) ? view.describeFailure(item.name) : info?.[item.name];

		return (
			<Option
				key={item.name}
				label={item.name}
				badge={<>{offlineBadge(item)}{problemBadge(item, failed)}</>}
				info={description}
				selected={selected}
				marked={shownInstead}
				dimmed={needsKey(item)}
				onPress={needsKey(item) ? onOpenKeys : () => choose(item.name)}
			/>
		);
	};

	// Below the list, so it is in reach however far the list is scrolled.
	const footer = (
		<Touchable style={styles.offline} onPress={onOpenOffline}>
			<Icon name="download" size={20} color={colors.textMuted} />
			<View style={styles.offlineText}>
				<Text style={styles.offlineTitle}>{t('mobile:offlineAreas.title')}</Text>
				<Hint>{areas.length ? t('mobile:basemap.areasSummary', { count: areas.length, size: toMegabytes(areaBytes) }) : t('mobile:basemap.areasNone')}</Hint>
			</View>
			<Icon name="chevron-right" size={20} color={colors.textMuted} />
		</Touchable>
	);

	return (
		<Sheet visible={visible} title={t('map:changeMapLabel')} onClose={onClose} footer={footer}>
			<Hint>{t('mobile:basemap.legend')}</Hint>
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
		</Sheet>
	);
};
