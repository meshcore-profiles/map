import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@mobile/ui/Icon';
import { Touchable } from '@mobile/ui/Touchable';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, MIN_TOUCH, spacing, typography } from '../theme';

const GRIP_HEIGHT = spacing.sm + 4;
export const SHEET_HEADER_HEIGHT = GRIP_HEIGHT + MIN_TOUCH;

const styles = StyleSheet.create({
	grip: { paddingTop: spacing.sm },
	handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong },
	header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.sm },
	title: { ...typography.title, flex: 1 },
	close: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});

export const SheetHeader = ({ title, icon, onClose, panHandlers }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();

	return (
		<View {...panHandlers}>
			<View style={styles.grip}><View style={styles.handle} /></View>
			<View style={styles.header}>
				{icon && <Icon name={icon} size={24} color={accentBright} />}
				<Text style={styles.title} numberOfLines={2} accessibilityRole="header">{title}</Text>
				<Touchable haptic={null} onPress={onClose} style={styles.close} hitSlop={8} accessibilityLabel={t('close')}>
					<Icon name="close" size={20} color={colors.textMuted} />
				</Touchable>
			</View>
		</View>
	);
};
