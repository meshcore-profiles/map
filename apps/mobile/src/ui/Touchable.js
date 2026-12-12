import { Pressable } from 'react-native';
import { haptics } from './haptics';

export const Touchable = ({ onPress, haptic = 'tap', accessibilityRole = 'button', ...props }) => (
	<Pressable
		accessibilityRole={accessibilityRole}
		{...props}
		onPress={event => {
			if (haptic) haptics[haptic]();
			onPress?.(event);
		}}
	/>
);
