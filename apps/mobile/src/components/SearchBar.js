import { useCallback, useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { Spinner } from '../ui/Spinner';
import { colors, MIN_TOUCH, radius, SEARCH_BAR_HEIGHT, spacing, surface, typography } from '../theme';
import { NodeResult } from './NodeResult';
import { useNodeSearch } from './useNodeSearch';

const styles = StyleSheet.create({
	root: { flex: 1 },
	bar: { ...surface, minHeight: SEARCH_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: spacing.xs },
	input: { flex: 1, minHeight: MIN_TOUCH, color: colors.text, fontSize: typography.body.fontSize, paddingHorizontal: spacing.sm },
	clear: { padding: spacing.xs },
	actions: { flexDirection: 'row', alignItems: 'center' },
	results: { ...surface, marginTop: spacing.xs, maxHeight: 280, borderRadius: radius.md },
	resultsContent: { padding: spacing.xs },
	empty: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg },
	emptyText: typography.secondary,
});

const keyOf = node => node.public_key;

// below: what shows under the bar while nothing is searched; the results take its place.
export const SearchBar = ({ nodes, onSelect, leading, below, children }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const [query, setQuery] = useState('');
	const wanted = query.trim();
	const found = useNodeSearch(nodes, wanted);
	const searching = found.query !== wanted;

	const select = useCallback(node => {
		haptics.tap();
		Keyboard.dismiss();
		setQuery('');
		onSelect(node);
	}, [onSelect]);
	const renderItem = useCallback(({ item }) => <NodeResult node={item} onPress={select} />, [select]);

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
			{wanted.length > 0 ? (
				<FlatList
					style={styles.results}
					contentContainerStyle={styles.resultsContent}
					data={found.results}
					keyExtractor={keyOf}
					keyboardShouldPersistTaps="handled"
					ListEmptyComponent={(
						<View style={styles.empty} accessibilityLiveRegion="polite">
							{searching && <Spinner size={18} color={accentBright} />}
							<Text style={styles.emptyText}>{t(searching ? 'mobile:search.searching' : 'mobile:search.noResults')}</Text>
						</View>
					)}
					renderItem={renderItem}
				/>
			) : below}
		</View>
	);
};
