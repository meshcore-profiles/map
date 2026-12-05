import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, control, CONTROL_HEIGHT, spacing, tint } from '../theme';
import { Field, Hint } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Touchable } from '../ui/Touchable';

const styles = StyleSheet.create({
	root: { gap: spacing.xs },
	row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
	field: { flex: 1 },
	pick: { ...control, width: CONTROL_HEIGHT + spacing.sm, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
});

// A point of a tool: typed as a node name or coordinates, or picked on the map with the button beside the field.
export const PointField = ({ label, value, placeholder, picking, pickLabel, onChangeText, onEndEditing, onTogglePick }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();

	return (
		<View style={styles.root}>
			<View style={styles.row}>
				<View style={styles.field}>
					<Field label={label} value={value} onChangeText={onChangeText} onEndEditing={onEndEditing} placeholder={placeholder} accessibilityLabel={label ?? placeholder} />
				</View>
				<Touchable style={[styles.pick, picking && tint(accentBright)]} onPress={onTogglePick} accessibilityLabel={pickLabel} accessibilityState={{ selected: picking }}>
					<Icon name="map-pin" size={22} color={picking ? accentBright : colors.text} />
				</Touchable>
			</View>
			{picking && <Hint>{t('mobile:tools.picking')}</Hint>}
		</View>
	);
};
