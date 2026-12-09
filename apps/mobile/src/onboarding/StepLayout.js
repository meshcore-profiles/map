import { createContext, useContext, useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, MIN_TOUCH, radius, spacing, surface, tint, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { SHEET_BLEED, sheetEdges } from '../ui/Sheet';
import { Touchable } from '../ui/Touchable';
import { Blur } from './parts';

const MAX_WIDTH = 480;
// Limit the panel height to keep part of the map visible.
const MAX_HEIGHT = 0.74;
// On a lower window, such as a phone held sideways, buttons kept in place would leave almost no room for the content.
const SHORT_WINDOW = 500;
const BADGE_SIZE = 80;
const BADGE_ICON_SIZE = 46;
// The badge beside the heading of a step with much to show.
const SIDE_BADGE_SIZE = 56;
const SIDE_BADGE_ICON_SIZE = 32;
const ENTER_MS = 220;
const ENTER_SHIFT = 16;

// Steps over the map use a bottom panel. Other steps fill the screen.
export const OverMapContext = createContext(false);

const styles = StyleSheet.create({
	page: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
	panel: { ...surface, alignSelf: 'center', borderBottomWidth: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, ...sheetEdges },
	header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingTop: spacing.xs },
	side: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
	segments: { flex: 1, flexDirection: 'row', gap: spacing.sm },
	segment: { flex: 1, height: 6, borderRadius: radius.full, backgroundColor: `${colors.text}33` },
	scroll: { flexGrow: 0, flexShrink: 1 },
	pageScroll: { flexGrow: 1, justifyContent: 'center' },
	content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.md },
	badge: { width: BADGE_SIZE, height: BADGE_SIZE, borderRadius: radius.full, borderWidth: 1, overflow: 'hidden', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
	// The title and its description read as one; what follows them stands a little further off.
	heading: { gap: spacing.xs, marginBottom: spacing.sm },
	title: { ...typography.display, textAlign: 'center' },
	text: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
	sideHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
	sideBadge: { width: SIDE_BADGE_SIZE, height: SIDE_BADGE_SIZE, borderRadius: radius.full, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
	sideWords: { flex: 1, gap: spacing.xs },
	left: { textAlign: 'left' },
	footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing.md },
});

// iconBeside puts a smaller icon to the left of the title and the text, which saves height. A null onBack hides the Back button; onClose, given in a guide opened again, adds one that leaves it. Custom media replaces the default icon, which is left out over the map to save room.
export const StepLayout = ({ progress: { index, count, onBack, onClose }, icon, iconBeside, media, title, text, children, footer }) => {
	const { t } = useI18n();
	const { accent, accentBright } = useTheme();
	const insets = useSafeAreaInsets();
	const { width, height } = useWindowDimensions();
	const overMap = useContext(OverMapContext);
	const [enter] = useState(() => new Animated.Value(0));

	useEffect(() => {
		Animated.timing(enter, { toValue: 1, duration: ENTER_MS, useNativeDriver: true }).start();
	}, [enter]);

	const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [ENTER_SHIFT, 0] });
	// Include the bleed in the width so the panel extends past both side edges on narrow screens.
	const panelSize = { width: Math.min(width, MAX_WIDTH) + 2 * SHEET_BLEED, maxHeight: height * MAX_HEIGHT };

	const scrollFooter = height < SHORT_WINDOW;
	const actions = <View style={styles.footer}>{footer}</View>;
	const words = (
		<>
			<Text style={[styles.title, iconBeside && styles.left]} accessibilityRole="header">{title}</Text>
			{text && <Text style={[styles.text, iconBeside && styles.left]}>{text}</Text>}
		</>
	);
	const heading = iconBeside ? (
		<View style={styles.sideHeading}>
			<Blur style={[styles.sideBadge, tint(accent)]}><Icon name={icon} size={SIDE_BADGE_ICON_SIZE} color={accentBright} /></Blur>
			<View style={styles.sideWords}>{words}</View>
		</View>
	) : (
		<>
			{media ?? (!overMap && <Blur style={[styles.badge, tint(accent)]}><Icon name={icon} size={BADGE_ICON_SIZE} color={accentBright} /></Blur>)}
			<View style={styles.heading}>{words}</View>
		</>
	);

	return (
		<View style={[overMap ? [styles.panel, panelSize] : [styles.page, { paddingTop: insets.top }], { paddingBottom: insets.bottom + spacing.lg }]}>
			<View style={styles.header}>
				<View style={styles.side}>
					{onBack && <Touchable style={styles.side} onPress={onBack} accessibilityLabel={t('onboarding:back')}><Icon name="chevron-left" color={colors.text} /></Touchable>}
				</View>
				<View style={styles.segments} accessible accessibilityLabel={t('onboarding:step', { step: index + 1, count })}>
					{Array.from({ length: count }, (_, step) => <View key={step} style={[styles.segment, step <= index && { backgroundColor: accentBright }]} />)}
				</View>
				<View style={styles.side}>
					{onClose && <Touchable style={styles.side} onPress={onClose} accessibilityLabel={t('common:close')}><Icon name="close" size={20} color={colors.text} /></Touchable>}
				</View>
			</View>
			<ScrollView style={overMap && styles.scroll} contentContainerStyle={!overMap && styles.pageScroll} keyboardShouldPersistTaps="handled">
				<Animated.View style={[styles.content, { opacity: enter, transform: [{ translateY }] }]}>
					{heading}
					{children}
				</Animated.View>
				{scrollFooter && actions}
			</ScrollView>
			{!scrollFooter && actions}
		</View>
	);
};
