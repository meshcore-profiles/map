import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NODE_TYPE_COLORS } from '@meshcore-map/core/colors';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { Icon } from '../ui/Icon';
import { MIN_TOUCH, NODE_TYPE_ICONS, radius, spacing, typography } from '../theme';

const styles = StyleSheet.create({
	item: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.sm },
	text: { flex: 1 },
	name: typography.body,
	key: typography.mono,
});

// A found node in a list of search results.
export const NodeResult = ({ node, onPress }) => (
	<Pressable style={styles.item} onPress={() => onPress(node)} accessibilityRole="button">
		<Icon name={NODE_TYPE_ICONS[node.type]} size={22} color={NODE_TYPE_COLORS[node.type]} />
		<View style={styles.text}>
			<Text style={styles.name} numberOfLines={1}>{node.adv_name}</Text>
			<Text style={styles.key}>{truncateKey(node.public_key)}</Text>
		</View>
	</Pressable>
);
