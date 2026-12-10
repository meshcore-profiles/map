import { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { discColor, discHue } from '@meshcore-map/core/client-discs';
import { NODE_TYPE_ICON_NAMES } from '@meshcore-map/core/colors';
import { getNameIconLabel } from '@meshcore-map/core/node-utils';
import { useI18n } from '../i18n';
import { Icon } from '../ui/Icon';
import { colors, MIN_TOUCH, NODE_TYPE_ICONS, radius, spacing, typography } from '../theme';
import { NODE_IMAGES } from './nodeImages';

const MARKER_SIZE = 30;

const styles = StyleSheet.create({
	item: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.sm },
	pressed: { backgroundColor: colors.chip },
	marker: { width: MARKER_SIZE, height: MARKER_SIZE },
	disc: { width: MARKER_SIZE, height: MARKER_SIZE, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
	discLabel: { color: colors.onAccent, fontSize: 12, fontWeight: '700' },
	text: { flex: 1 },
	name: { ...typography.body, lineHeight: 20 },
	key: { ...typography.mono, lineHeight: 17 },
});

// The node's marker as the map draws it: a companion's disc takes its color and letters from the name, any other node shows how recently it was updated.
const Marker = ({ node }) => {
	if (node.type !== 1) {
		const image = NODE_IMAGES[`${NODE_TYPE_ICON_NAMES[node.type]}-${node.status}`];

		return image ? <Image source={image} style={styles.marker} /> : <Icon name={NODE_TYPE_ICONS[node.type] ?? 'info'} size={22} color={colors.textMuted} />;
	}

	const label = getNameIconLabel(node.adv_name);

	return (
		<View style={[styles.disc, { backgroundColor: discColor(discHue(node.adv_name)) }]}>
			{label ? <Text style={styles.discLabel} numberOfLines={1}>{label}</Text> : <Icon name={NODE_TYPE_ICONS[1]} size={16} color={colors.onAccent} />}
		</View>
	);
};

// A found node in a list of search results. onPress gets the node, so one function serves the whole list.
export const NodeResult = memo(({ node, onPress }) => {
	const { t } = useI18n();
	const state = node.type === 1 ? t('node:types.client') : t(`node:status.${node.status}`);

	return (
		<Pressable style={({ pressed }) => [styles.item, pressed && styles.pressed]} onPress={() => onPress(node)} accessibilityRole="button" accessibilityLabel={`${node.adv_name}, ${state}`}>
			<Marker node={node} />
			<View style={styles.text}>
				<Text style={styles.name} numberOfLines={1}>{node.adv_name}</Text>
				<Text style={styles.key} numberOfLines={1} ellipsizeMode="middle">{node.public_key}</Text>
			</View>
		</Pressable>
	);
});
