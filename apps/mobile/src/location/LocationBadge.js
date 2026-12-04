import { StyleSheet, Text, View } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { isPrecise } from '@meshcore-map/core/location-search';
import { useI18n } from '../i18n';
import { colors, radius, spacing, surface, tint, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { Touchable } from '../ui/Touchable';
import { formatPosition } from './formatPosition';

// The size of the quick chips under the search bar, which the badge on the map sits below.
const styles = StyleSheet.create({
	pill: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1 },
	inline: { alignSelf: 'center' },
	floating: { ...surface, alignSelf: 'flex-start', marginLeft: spacing.xs },
	pressed: { opacity: 0.8 },
	text: typography.action,
	summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
	summaryIcon: { width: 44, height: 44, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
	summaryText: { flex: 1, gap: 2 },
	summaryTitle: typography.label,
	coordinates: typography.mono,
});

const TONES = { good: colors.green, warn: colors.amber, neutral: colors.textMuted };

// Where the shown position comes from and how far off it may be. live: read from the device just now; without it a device position is the saved one.
// The system does not say whether a fix came from GPS or from the networks, so a device position is told apart by its accuracy.
const describe = ({ source, live, accuracy }) => {
	if (source === 'manual') return { key: 'manual', tone: 'warn', icon: 'map-pin' };
	if (!live) return { key: accuracy ? 'savedAccuracy' : 'saved', tone: 'neutral', icon: 'locate' };
	if (!accuracy) return { key: 'live', tone: 'good', icon: 'locate' };

	return isPrecise({ accuracy }) ? { key: 'precise', tone: 'good', icon: 'locate' } : { key: 'rough', tone: 'warn', icon: 'locate' };
};

const useBadge = position => {
	const { t } = useI18n();
	const { key, tone, icon } = describe(position);

	return { label: t(`mobile:location.badge.${key}`, { accuracy: position.accuracy ? formatDistance(position.accuracy) : '' }), color: TONES[tone], icon };
};

const Content = ({ label, color, icon }) => (
	<>
		<Icon name={icon} size={16} color={color} />
		<Text style={styles.text}>{label}</Text>
	</>
);

// In panels and in the welcome setup.
export const LocationBadge = ({ position }) => {
	const badge = useBadge(position);

	return (
		<View style={[styles.pill, styles.inline, tint(badge.color)]}>
			<Content {...badge} />
		</View>
	);
};

// At the head of the location panel: the same facts, with the coordinates, which can be selected and copied.
export const LocationSummary = ({ position }) => {
	const { label, color, icon } = useBadge(position);

	return (
		<View style={styles.summary}>
			<View style={[styles.summaryIcon, tint(color)]}><Icon name={icon} size={22} color={color} /></View>
			<View style={styles.summaryText}>
				<Text style={styles.summaryTitle}>{label}</Text>
				<Text style={styles.coordinates} selectable>{formatPosition(position)}</Text>
			</View>
		</View>
	);
};

// On the map, looking like the chips above it; a tap opens the location panel.
export const FloatingLocationBadge = ({ position, onPress }) => {
	const badge = useBadge(position);

	return (
		<Touchable style={({ pressed }) => [styles.pill, styles.floating, pressed && styles.pressed]} onPress={onPress} accessibilityLabel={badge.label}>
			<Content {...badge} />
		</Touchable>
	);
};
