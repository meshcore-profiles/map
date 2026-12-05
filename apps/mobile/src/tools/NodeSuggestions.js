import { StyleSheet, Text, View } from 'react-native';
import { NodeResult } from '../components/NodeResult';
import { useNodeSearch } from '../components/useNodeSearch';
import { useI18n } from '../i18n';
import { haptics } from '../ui/haptics';
import { card, spacing, typography } from '../theme';

// The list sits inside the scrolled content of a tool panel, so it stays short; typing more narrows it down.
const LIMIT = 8;

const styles = StyleSheet.create({
	root: { ...card, padding: spacing.xs },
	empty: { ...typography.secondary, padding: spacing.md },
});

// The nodes matching what is typed into a tool's field; nothing for an empty query. exclude(node) leaves out those the field cannot take.
export const NodeSuggestions = ({ nodes, query, exclude, onSelect }) => {
	const { t } = useI18n();
	const found = useNodeSearch(nodes, query);

	// Until a search ends the previous matches stay; with none of them there is nothing to say yet.
	if (!query || (found.results.length === 0 && found.query !== query)) return null;

	const results = exclude ? found.results.filter(node => !exclude(node)) : found.results;

	const select = node => {
		haptics.tap();
		onSelect(node);
	};

	return (
		<View style={styles.root}>
			{results.length === 0 && <Text style={styles.empty}>{t('common:point.noResults')}</Text>}
			{results.slice(0, LIMIT).map(node => <NodeResult key={node.public_key} node={node} onPress={select} />)}
		</View>
	);
};
