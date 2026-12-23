import { StyleSheet } from 'react-native';
import { Icon } from '@mobile/ui/Icon';
import { Tooltip } from '@mobile/ui/Tooltip';
import { useTheme } from '../state/ThemeContext';
import { colors, radius, surface } from '../theme';

export const FAB_SIZE = 46;

const styles = StyleSheet.create({
	fab: { ...surface, backgroundColor: `${colors.panelSolid}d9`, elevation: 0, boxShadow: `0 4px 14px ${colors.shadow}66`, width: FAB_SIZE, height: FAB_SIZE, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
	pressed: { opacity: 0.8, transform: [{ scale: 0.95 }] },
});

export const Fab = ({ icon, label, onPress, primary }) => {
	const { accent, accentBright } = useTheme();

	return (
		<Tooltip text={label} onPress={onPress} accessibilityLabel={label} style={({ pressed }) => [styles.fab, primary && { backgroundColor: accent, borderColor: accentBright }, pressed && styles.pressed]}>
			<Icon name={icon} size={22} color={primary ? colors.onAccent : colors.text} />
		</Tooltip>
	);
};
