import { Animated, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop, OverlayModal } from './Overlay';
import { SheetHeader } from './SheetHeader';
import { useHardwareBack } from './useHardwareBack';
import { useSheetMotion } from './useSheetMotion';
import { colors, radius, spacing, surface, TOP_BAR_HEIGHT } from '../theme';
import { useI18n } from '../i18n';

// Share of the window height the docked panel may take; the camera padding in MapScreen relies on it.
export const DOCKED_MAX_HEIGHT = 0.5;
export const DOCKED_EXPANDED_MAX_HEIGHT = 0.88;
// Room under the search bar for the map credits, which move there while a panel is docked.
const CREDITS_ROOM = 56;

// The height an expanded docked panel may reach in a window of this height: under the search bar and the credits, but never less than half the window.
export const expandedPanelHeight = (height, topInset) => Math.max(height * DOCKED_MAX_HEIGHT, Math.min(height * DOCKED_EXPANDED_MAX_HEIGHT, height - topInset - TOP_BAR_HEIGHT - CREDITS_ROOM));
// Bottom sheets reach this far past the sides and the bottom of the screen: their outermost pixels would otherwise let the map show through as a thin gap.
export const SHEET_BLEED = 1;
export const sheetEdges = { marginHorizontal: -SHEET_BLEED, marginBottom: -SHEET_BLEED };

const styles = StyleSheet.create({
	root: { flex: 1, justifyContent: 'flex-end' },
	sheet: { backgroundColor: colors.panelSolid, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.borderStrong, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, ...sheetEdges },
	docked: { position: 'absolute', left: 0, right: 0, bottom: 0 },
	dockedSheet: surface,
	content: { paddingHorizontal: spacing.lg, paddingTop: 0, paddingBottom: spacing.lg, gap: spacing.md },
	footer: { padding: spacing.lg, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});

// For a sheet with more than one view: onBack takes over the Android back button, and a new scrollKey starts the content from the top.
export const Sheet = ({ visible = true, title, onClose, onBack, scrollKey, children, footer }) => {
	const { t } = useI18n();
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const { translateY, backdropOpacity, panHandlers, close } = useSheetMotion({ visible, onClose });

	return (
		<OverlayModal visible={visible} onRequestClose={onBack ?? close}>
			<KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
				<Backdrop opacity={backdropOpacity} onPress={close} label={t('close')} />
				<Animated.View style={[styles.sheet, { maxHeight: height * 0.88, paddingBottom: insets.bottom + SHEET_BLEED, transform: [{ translateY }] }]}>
					<SheetHeader title={title} onClose={close} panHandlers={panHandlers} />
					<ScrollView key={scrollKey} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
					{footer && <View style={styles.footer}>{footer}</View>}
				</Animated.View>
			</KeyboardAvoidingView>
		</OverlayModal>
	);
};

export const DockedSheet = ({ title, visible = true, onClose, onExited, children, footer }) => {
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const { translateY, maxHeight, panHandlers, close } = useSheetMotion({ visible, onClose, animateOut: true, onExited, snaps: [height * DOCKED_MAX_HEIGHT, expandedPanelHeight(height, insets.top)] });

	useHardwareBack(visible, close);

	return (
		// Two nodes: an Animated node cannot mix drivers, and the slide (transform) is native while the resize (maxHeight, a layout property) is not.
		<Animated.View style={[styles.docked, { transform: [{ translateY }] }]}>
			<Animated.View style={[styles.sheet, styles.dockedSheet, { maxHeight, paddingBottom: insets.bottom + SHEET_BLEED }]}>
				<SheetHeader title={title} onClose={close} panHandlers={panHandlers} />
				<ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" bounces={false}>{children}</ScrollView>
				{footer && <View style={styles.footer}>{footer}</View>}
			</Animated.View>
		</Animated.View>
	);
};
