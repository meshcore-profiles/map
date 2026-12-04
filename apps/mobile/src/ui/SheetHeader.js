import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, MIN_TOUCH, spacing } from '../theme';
import { Icon } from './Icon';

const GRIP_HEIGHT = spacing.sm + 4;
// The part of a sheet that stays visible when it is collapsed to its header.
export const SHEET_HEADER_HEIGHT = GRIP_HEIGHT + spacing.sm + MIN_TOUCH;

const styles = StyleSheet.create({
	grip: { paddingTop: spacing.sm },
	handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong },
	header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.sm, paddingTop: spacing.sm },
	title: { flex: 1, color: colors.text, fontSize: 22, fontWeight: '700' },
	close: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});

// Grip, optional icon, title and close button; panHandlers make the whole header draggable.
export const SheetHeader = ({ title, icon, onClose, panHandlers }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();

	return (
		<View {...panHandlers}>
			<View style={styles.grip}><View style={styles.handle} /></View>
			<View style={styles.header}>
				{icon && <Icon name={icon} size={26} color={accentBright} />}
				<Text style={styles.title} numberOfLines={2} accessibilityRole="header">{title}</Text>
				<Pressable onPress={onClose} style={styles.close} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('close')}>
					<Icon name="close" size={20} color={colors.textMuted} />
				</Pressable>
			</View>
		</View>
	);
};
