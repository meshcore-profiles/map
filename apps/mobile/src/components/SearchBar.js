import { useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useI18n } from '../i18n';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { colors, MIN_TOUCH, radius, spacing, surface, typography } from '../theme';
import { NodeResult } from './NodeResult';
import { useNodeSearch } from './useNodeSearch';

const styles = StyleSheet.create({
	root: { flex: 1 },
	bar: { ...surface, minHeight: MIN_TOUCH + 8, flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: spacing.xs },
	input: { flex: 1, minHeight: MIN_TOUCH, color: colors.text, fontSize: typography.body.fontSize, paddingHorizontal: spacing.sm },
	clear: { padding: spacing.xs },
	actions: { flexDirection: 'row', alignItems: 'center' },
	results: { ...surface, marginTop: spacing.xs, maxHeight: 280, borderRadius: radius.md, padding: spacing.xs },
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
					renderItem={({ item }) => <NodeResult node={item} onPress={select} />}
				/>
			)}
		</View>
	);
};
