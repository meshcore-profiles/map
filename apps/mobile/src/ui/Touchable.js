import { Pressable, StyleSheet } from 'react-native';
import { haptics } from './haptics';

const styles = StyleSheet.create({
	clip: { overflow: 'hidden' },
	pressed: { opacity: 0.6 },
});

// Pressing dims the element itself, as in the MeshCore Flasher app.
const feedbackStyle = style => state => [typeof style === 'function' ? style(state) : style, styles.clip, state.pressed && styles.pressed];

export const Touchable = ({ style, onPress, haptic = 'tap', accessibilityRole = 'button', ...props }) => (
	<Pressable
		style={feedbackStyle(style)}
		accessibilityRole={accessibilityRole}
		{...props}
		onPress={event => {
			if (haptic) haptics[haptic]();
			onPress?.(event);
		}}
	/>
);
