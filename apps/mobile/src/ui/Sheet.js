import { Animated, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHardwareBack } from '@mobile/ui/useHardwareBack';
import { useSheetMotion } from '@mobile/ui/useSheetMotion';
import { PanelNavigationBarHider, usePanelBottomInset } from './NavigationBarHider';
import { Backdrop, OverlayModal } from './Overlay';
import { SheetHeader } from './SheetHeader';
import { RememberedScrollView } from './viewMemory';
import { colors, radius, spacing, surface, TOP_BAR_HEIGHT } from '../theme';
import { useI18n } from '../i18n';

// Share of the window height the docked panel may take; the camera padding in MapScreen relies on it.
export const DOCKED_MAX_HEIGHT = 0.5;
const DOCKED_EXPANDED_MAX_HEIGHT = 0.88;
const CREDITS_ROOM = 56;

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

// The room for the navigation bar has to be measured in the sheet's own window: a bar swiped back there does not reach the activity's insets.
const SheetSurface = ({ style, onLayout, children }) => {
	const bottom = usePanelBottomInset();

	return <Animated.View onLayout={onLayout} style={[style, { paddingBottom: bottom + SHEET_BLEED }]}>{children}</Animated.View>;
};

export const Sheet = ({ visible = true, title, onClose, onBack, memoryKey, scrollKey = memoryKey, children, footer }) => {
	const { t } = useI18n();
	const { height } = useWindowDimensions();
	const { translateY, backdropOpacity, panHandlers, onLayout, close } = useSheetMotion({ visible, onClose });

	return (
		<OverlayModal visible={visible} onRequestClose={onBack ?? close}>
			<KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
				<Backdrop opacity={backdropOpacity} onPress={close} label={t('close')} />
				<SheetSurface onLayout={onLayout} style={[styles.sheet, { maxHeight: height * 0.88, transform: [{ translateY }] }]}>
					<PanelNavigationBarHider />
					<SheetHeader title={title} onClose={close} panHandlers={panHandlers} />
					<RememberedScrollView key={scrollKey} memoryKey={memoryKey} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</RememberedScrollView>
					{footer && <View style={styles.footer}>{footer}</View>}
				</SheetSurface>
			</KeyboardAvoidingView>
		</OverlayModal>
	);
};

export const DockedSheet = ({ title, visible = true, onClose, onExited, scrollKey, children, footer }) => {
	const { top } = useSafeAreaInsets();
	const bottom = usePanelBottomInset();
	const { height } = useWindowDimensions();
	const { translateY, maxHeight, panHandlers, onLayout, close } = useSheetMotion({ visible, onClose, animateOut: true, onExited, snaps: [height * DOCKED_MAX_HEIGHT, expandedPanelHeight(height, top)] });

	useHardwareBack(visible, close);

	return (
		// Two nodes: an Animated node cannot mix drivers, and the slide (transform) is native while the resize (maxHeight, a layout property) is not.
		<Animated.View onLayout={onLayout} style={[styles.docked, { transform: [{ translateY }] }]}>
			<Animated.View style={[styles.sheet, styles.dockedSheet, { maxHeight, paddingBottom: bottom + SHEET_BLEED }]}>
				{visible && <PanelNavigationBarHider />}
				<SheetHeader title={title} onClose={close} panHandlers={panHandlers} />
				<ScrollView key={scrollKey} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" bounces={false}>{children}</ScrollView>
				{footer && <View style={styles.footer}>{footer}</View>}
			</Animated.View>
		</Animated.View>
	);
};
