import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../state/ThemeContext';
import { colors, MIN_TOUCH, radius, spacing, surface, typography } from '../theme';
import { Icon } from './Icon';
import { Spinner } from './Spinner';
import { Touchable } from './Touchable';

const MAX_WIDTH = 480;
const ICON_SIZE = 20;

const STATUSES = {
	success: { icon: 'check', color: colors.green },
	error: { icon: 'warning', color: colors.redBright },
	warning: { icon: 'warning', color: colors.amber },
	info: { icon: 'info', color: colors.blue },
};

const styles = StyleSheet.create({
	notice: { ...surface, width: '100%', maxWidth: MAX_WIDTH, borderRadius: radius.md, overflow: 'hidden' },
	row: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH + spacing.xs, paddingLeft: spacing.md },
	mark: { width: ICON_SIZE, alignItems: 'center' },
	text: { ...typography.secondary, flex: 1, color: colors.text, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
	action: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.md },
	track: { height: 3, backgroundColor: colors.chip },
	bar: { height: '100%' },
});

// The one look of every message over the map: toasts, the loading status and banners.
// loading replaces the status icon with a spinner; progress (0-100) adds a bar; action: { label, onPress }.
export const Notice = ({ message, status = 'info', loading, progress, action }) => {
	const { accent, accentBright } = useTheme();
	const { icon, color } = STATUSES[status] ?? STATUSES.info;

	return (
		<View style={styles.notice} accessibilityLiveRegion="polite">
			<View style={styles.row}>
				<View style={styles.mark}>
					{loading ? <Spinner size={ICON_SIZE} color={accentBright} /> : <Icon name={icon} size={ICON_SIZE} color={color} />}
				</View>
				<Text style={styles.text}>{message}</Text>
				{action && (
					<Touchable style={styles.action} onPress={action.onPress}>
						<Text style={[typography.action, { color: accentBright }]}>{action.label}</Text>
					</Touchable>
				)}
			</View>
			{progress != null && (
				<View style={styles.track}><View style={[styles.bar, { width: `${progress}%`, backgroundColor: accent }]} /></View>
			)}
		</View>
	);
};
