import { Animated, Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMotionScale } from '@mobile/ui/motion';
import { colors, spacing } from '../theme';
import { ToastViewport } from './Toast';

const styles = StyleSheet.create({
	dim: { backgroundColor: colors.scrim },
});

// The window every overlay (sheets, dialogs, menus, tooltips) lives in: transparent and drawn under the system bars, so the dim covers the whole screen.
export const OverlayModal = ({ visible = true, animationType = 'none', onRequestClose, children }) => {
	const insets = useSafeAreaInsets();
	const scale = useMotionScale();

	return (
		<Modal visible={visible} transparent animationType={scale ? animationType : 'none'} onRequestClose={onRequestClose} statusBarTranslucent navigationBarTranslucent>
			<SafeAreaProvider>
				{children}
				<ToastViewport top={insets.top + spacing.sm} />
			</SafeAreaProvider>
		</Modal>
	);
};

// opacity: an Animated value when the caller fades the dim itself (the sheets slide in).
export const Backdrop = ({ onPress, label, dimmed = true, opacity }) => (
	<Animated.View style={[StyleSheet.absoluteFill, dimmed && styles.dim, opacity && { opacity }]}>
		<Pressable style={StyleSheet.absoluteFill} onPress={onPress} accessibilityLabel={label} />
	</Animated.View>
);
