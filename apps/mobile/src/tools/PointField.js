import { useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { describePoint, pointFromNode, suggestionQuery } from '@meshcore-map/core/points';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, control, CONTROL_HEIGHT, spacing, tint } from '../theme';
import { Field, Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Touchable } from '../ui/Touchable';
import { NodeSuggestions } from './NodeSuggestions';

const styles = StyleSheet.create({
	root: { gap: spacing.xs },
	row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
	field: { flex: 1 },
	pick: { ...control, width: CONTROL_HEIGHT + spacing.sm, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
});

// A point of a tool: typed as a node name or coordinates, chosen from the nodes suggested while typing, or picked on the map with the button beside the
// field. input: the state from usePointInput; exclude(node) leaves nodes out of the suggestions.
export const PointField = ({ input, nodes, exclude, label, placeholder, picking, pickLabel, onSelect, onTogglePick }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const [typing, setTyping] = useState(false);
	const { point, text } = input;
	// A field that says what its point is has nothing left to suggest.
	const query = typing && !(point && text === describePoint(point)) ? suggestionQuery(text) : '';

	const changeText = next => {
		setTyping(true);
		input.setText(next);
	};

	const endEditing = () => {
		setTyping(false);
		input.resolve();
	};

	const select = node => {
		setTyping(false);
		input.assign(pointFromNode(node));
		onSelect();
		Keyboard.dismiss();
	};

	return (
		<View style={styles.root}>
			<View style={styles.row}>
				<View style={styles.field}>
					<Field label={label} value={text} onChangeText={changeText} onEndEditing={endEditing} placeholder={placeholder} accessibilityLabel={label ?? placeholder} />
				</View>
				<Touchable style={[styles.pick, picking && tint(accentBright)]} onPress={onTogglePick} accessibilityLabel={pickLabel} accessibilityState={{ selected: picking }}>
					<Icon name="map-pin" size={22} color={picking ? accentBright : colors.text} />
				</Touchable>
			</View>
			<NodeSuggestions nodes={nodes} query={query} exclude={exclude} onSelect={select} />
			{picking && <Hint>{t('mobile:tools.picking')}</Hint>}
		</View>
	);
};
