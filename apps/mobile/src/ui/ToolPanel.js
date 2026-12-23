import { useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHardwareBack } from '@mobile/ui/useHardwareBack';
import { useSheetMotion } from '@mobile/ui/useSheetMotion';
import { DOCKED_MAX_HEIGHT, expandedPanelHeight, SHEET_BLEED, sheetEdges } from './Sheet';
import { SHEET_HEADER_HEIGHT, SheetHeader } from './SheetHeader';
import { PanelNavigationBarHider, usePanelBottomInset } from './NavigationBarHider';
import { useKeyboardHeight } from './useKeyboardHeight';
import { colors, radius, spacing, surface } from '../theme';

const styles = StyleSheet.create({
	root: { position: 'absolute', left: 0, right: 0, bottom: 0 },
	panel: { ...surface, borderBottomWidth: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, overflow: 'hidden', ...sheetEdges },
	// Everything under the header. It gives up its height to a collapsed panel and clips the footer, which would otherwise spill into the bottom inset.
	body: { flexShrink: 1, overflow: 'hidden' },
	content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md },
	footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});

export const ToolPanel = ({ title, icon, onClose, children, footer }) => {
	const { top } = useSafeAreaInsets();
	const bottom = usePanelBottomInset();
	const { height } = useWindowDimensions();
	// With the keyboard open the panel sits on top of it (the keyboard covers the window, it does not resize it) and never grows past the space left above it.
	const keyboard = useKeyboardHeight();
	const bottomInset = (keyboard > 0 ? 0 : bottom) + SHEET_BLEED;
	const available = height - keyboard - top - spacing.lg;
	const { translateY, maxHeight, panHandlers, onLayout, close, snapTo } = useSheetMotion({
		visible: true,
		onClose,
		snaps: [SHEET_HEADER_HEIGHT + bottomInset, Math.min(height * DOCKED_MAX_HEIGHT, available), Math.min(keyboard > 0 ? available : expandedPanelHeight(height, top), available)],
		initialSnap: 1,
		dismissable: false,
	});

	useHardwareBack(true, close);

	// Typing needs the fields in view: the panel opens fully while the keyboard is up and goes back to half height after it.
	const keyboardShown = keyboard > 0;
	const previousKeyboardShown = useRef(false);
	useEffect(() => {
		if (keyboardShown !== previousKeyboardShown.current) snapTo(keyboardShown ? 2 : 1);
		previousKeyboardShown.current = keyboardShown;
	}, [keyboardShown, snapTo]);

	return (
		// Two nodes: the slide-in (transform) is native-driven, the resize (maxHeight, a layout property) is not, and one Animated node cannot mix drivers.
		<Animated.View onLayout={onLayout} style={[styles.root, { bottom: keyboard, transform: [{ translateY }] }]}>
			<Animated.View style={[styles.panel, { paddingBottom: bottomInset, maxHeight }]}>
				<PanelNavigationBarHider />
				<SheetHeader title={title} icon={icon} onClose={close} panHandlers={panHandlers} />
				<View style={styles.body}>
					<ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
					{footer && <View style={styles.footer}>{footer}</View>}
				</View>
			</Animated.View>
		</Animated.View>
	);
};
