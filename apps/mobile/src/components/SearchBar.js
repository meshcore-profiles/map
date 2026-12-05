import { useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { NODE_TYPE_COLORS } from '@meshcore-map/core/colors';
import { truncateKey } from '@meshcore-map/core/node-utils';
import { useI18n } from '../i18n';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { colors, MIN_TOUCH, NODE_TYPE_ICONS, radius, spacing, surface, typography } from '../theme';
import { useNodeSearch } from './useNodeSearch';

const styles = StyleSheet.create({
	root: { flex: 1 },
	bar: { ...surface, minHeight: MIN_TOUCH + 8, flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: spacing.xs },
	input: { flex: 1, minHeight: MIN_TOUCH, color: colors.text, fontSize: typography.body.fontSize, paddingHorizontal: spacing.sm },
	clear: { padding: spacing.xs },
	actions: { flexDirection: 'row', alignItems: 'center' },
	results: { ...surface, marginTop: spacing.xs, maxHeight: 280, borderRadius: radius.md, padding: spacing.xs },
	item: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.sm },
	itemText: { flex: 1 },
	name: typography.body,
	key: typography.mono,
	empty: { ...typography.secondary, padding: spacing.lg },
});

export const SearchBar = ({ nodes, onSelect, leading, children }) => {
	const { t } = useI18n();
	const [query, setQuery] = useState('');
	const wanted = query.trim();
	const found = useNodeSearch(nodes, wanted);

	const select = node => {
		haptics.tap();
		Keyboard.dismiss();
		setQuery('');
		onSelect(node);
	};

	return (
		<View style={styles.root}>
			<View style={styles.bar}>
				{leading ?? <Icon name="search" size={20} color={colors.textMuted} />}
				<TextInput
					style={styles.input}
					value={query}
					onChangeText={setQuery}
					placeholder={t('map:search.placeholder')}
					placeholderTextColor={colors.textMuted}
					autoCorrect={false}
					autoCapitalize="none"
					returnKeyType="search"
					accessibilityLabel={t('map:search.placeholder')}
				/>
				{query.length > 0 && (
					<Pressable onPress={() => setQuery('')} hitSlop={8} style={styles.clear} accessibilityRole="button" accessibilityLabel={t('common:clear')}>
						<Icon name="close" size={18} color={colors.textMuted} />
					</Pressable>
				)}
				<View style={styles.actions}>{children}</View>
			</View>
			{wanted.length > 0 && (
				<FlatList
					style={styles.results}
					data={found.results}
					keyExtractor={node => node.public_key}
					keyboardShouldPersistTaps="handled"
					ListEmptyComponent={found.query === wanted ? <Text style={styles.empty}>{t('mobile:search.noResults')}</Text> : null}
					renderItem={({ item }) => (
						<Pressable style={styles.item} onPress={() => select(item)} accessibilityRole="button">
							<Icon name={NODE_TYPE_ICONS[item.type]} size={22} color={NODE_TYPE_COLORS[item.type]} />
							<View style={styles.itemText}>
								<Text style={styles.name} numberOfLines={1}>{item.adv_name}</Text>
								<Text style={styles.key}>{truncateKey(item.public_key)}</Text>
							</View>
						</Pressable>
					)}
				/>
			)}
		</View>
	);
};
