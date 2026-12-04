import { useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DOCKED_EXPANDED_MAX_HEIGHT, DOCKED_MAX_HEIGHT } from './Sheet';
import { SHEET_HEADER_HEIGHT, SheetHeader } from './SheetHeader';
import { useHardwareBack } from './useHardwareBack';
import { useKeyboardHeight } from './useKeyboardHeight';
import { useSheetMotion } from './useSheetMotion';
import { colors, radius, shadow, spacing } from '../theme';

const styles = StyleSheet.create({
	root: { position: 'absolute', left: 0, right: 0, bottom: 0 },
	panel: { backgroundColor: colors.panelSolid, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.border, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, ...shadow },
	content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md },
});

export const ToolPanel = ({ title, icon, onClose, children }) => {
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	// With the keyboard open the panel sits on top of it (the keyboard covers the window, it does not resize it) and never grows past the space left above it.
	const keyboard = useKeyboardHeight();
	const bottomInset = keyboard > 0 ? 0 : insets.bottom;
	const available = height - keyboard - insets.top - spacing.lg;
	const { translateY, maxHeight, panHandlers, snapTo } = useSheetMotion({
		visible: true,
		onClose,
		snaps: [SHEET_HEADER_HEIGHT + bottomInset, Math.min(height * DOCKED_MAX_HEIGHT, available), Math.min(height * DOCKED_EXPANDED_MAX_HEIGHT, available)],
		initialSnap: 1,
		dismissable: false,
	});

	useHardwareBack(true, onClose);

	// Typing needs the fields in view: the panel opens fully while the keyboard is up and goes back to half height after it.
	const keyboardShown = keyboard > 0;
	const previousKeyboardShown = useRef(false);
	useEffect(() => {
		if (keyboardShown !== previousKeyboardShown.current) snapTo(keyboardShown ? 2 : 1);
		previousKeyboardShown.current = keyboardShown;
	}, [keyboardShown, snapTo]);

	return (
		// Two nodes: the slide-in (transform) is native-driven, the resize (maxHeight, a layout property) is not, and one Animated node cannot mix drivers.
		<Animated.View style={[styles.root, { bottom: keyboard, transform: [{ translateY }] }]}>
			<Animated.View style={[styles.panel, { paddingBottom: bottomInset, maxHeight }]}>
				<SheetHeader title={title} icon={icon} onClose={onClose} panHandlers={panHandlers} />
				<ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
			</Animated.View>
		</Animated.View>
	);
};
