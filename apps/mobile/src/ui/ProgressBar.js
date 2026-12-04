import { StyleSheet, View } from 'react-native';
import { useTheme } from '../state/ThemeContext';
import { colors, radius } from '../theme';

const styles = StyleSheet.create({
	track: { height: 8, borderRadius: radius.full, backgroundColor: colors.panelHover, overflow: 'hidden' },
	bar: { height: '100%' },
});

export const ProgressBar = ({ percent }) => {
	const { accent } = useTheme();
	const value = Math.min(100, Math.max(0, percent));

	return (
		<View style={styles.track} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}>
			<View style={[styles.bar, { width: `${value}%`, backgroundColor: accent }]} />
		</View>
	);
};
