import { Platform, Pressable, StyleSheet } from 'react-native';
import { haptics } from './haptics';
import { colors } from '../theme';

const RIPPLE = { color: colors.borderStrong, foreground: true };
const styles = StyleSheet.create({
	clip: { overflow: 'hidden' },
	pressed: { opacity: 0.8 },
});

const feedbackStyle = style => {
	if (Platform.OS === 'android') {
		return typeof style === 'function' ? state => [style(state), styles.clip] : [style, styles.clip];
	}

	return typeof style === 'function' ? style : ({ pressed }) => [style, pressed && styles.pressed];
};

export const Touchable = ({ style, onPress, haptic = 'tap', accessibilityRole = 'button', ...props }) => (
	<Pressable
		android_ripple={RIPPLE}
		style={feedbackStyle(style)}
		accessibilityRole={accessibilityRole}
		{...props}
		onPress={event => {
			if (haptic) haptics[haptic]();
			onPress?.(event);
		}}
	/>
);
