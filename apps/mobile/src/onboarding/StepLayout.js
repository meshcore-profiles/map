import { createContext, useContext, useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { colors, MIN_TOUCH, radius, spacing, surface, tint, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { sheetEdges } from '../ui/Sheet';
import { Touchable } from '../ui/Touchable';

const MAX_WIDTH = 480;
// Limit the panel height to keep part of the map visible.
const MAX_HEIGHT = 0.74;
const BADGE_SIZE = 72;
const ENTER_MS = 220;
const ENTER_SHIFT = 16;

// Steps over the map use a bottom panel. Other steps fill the screen.
export const OverMapContext = createContext(false);

const styles = StyleSheet.create({
	page: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
	panel: { ...surface, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, ...sheetEdges },
	header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingTop: spacing.xs },
	side: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
	progress: { flex: 1, gap: spacing.xs },
	segments: { flexDirection: 'row', gap: spacing.sm },
	segment: { flex: 1, height: 6, borderRadius: radius.full, backgroundColor: `${colors.text}33` },
	counter: { ...typography.small, textAlign: 'center' },
	scroll: { flexGrow: 0, flexShrink: 1 },
	pageScroll: { flexGrow: 1, justifyContent: 'center' },
	content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.md },
	badge: { width: BADGE_SIZE, height: BADGE_SIZE, borderRadius: radius.full, borderWidth: 1, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
	title: { ...typography.display, textAlign: 'center' },
	text: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
	footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing.md },
});

// A null onBack hides the Back button. Custom media replaces the default icon.
export const StepLayout = ({ progress: { index, count, onBack }, icon, media, title, text, children, footer }) => {
	const { t } = useI18n();
	const { accent, accentBright } = useTheme();
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const overMap = useContext(OverMapContext);
	const [enter] = useState(() => new Animated.Value(0));

	useEffect(() => {
		Animated.timing(enter, { toValue: 1, duration: ENTER_MS, useNativeDriver: true }).start();
	}, [enter]);

	const stepLabel = t('mobile:onboarding.step', { step: index + 1, count });
	const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [ENTER_SHIFT, 0] });

	return (
		<View style={[overMap ? [styles.panel, { maxHeight: height * MAX_HEIGHT }] : [styles.page, { paddingTop: insets.top }], { paddingBottom: insets.bottom + spacing.lg }]}>
			<View style={styles.header}>
				<View style={styles.side}>
					{onBack && <Touchable style={styles.side} onPress={onBack} accessibilityLabel={t('mobile:onboarding.back')}><Icon name="chevron-left" color={colors.text} /></Touchable>}
				</View>
				<View style={styles.progress} accessible accessibilityLabel={stepLabel}>
					<View style={styles.segments}>
						{Array.from({ length: count }, (_, step) => <View key={step} style={[styles.segment, step <= index && { backgroundColor: accentBright }]} />)}
					</View>
					<Text style={styles.counter}>{stepLabel}</Text>
				</View>
				<View style={styles.side} />
			</View>
			<ScrollView style={overMap && styles.scroll} contentContainerStyle={!overMap && styles.pageScroll} keyboardShouldPersistTaps="handled">
				<Animated.View style={[styles.content, { opacity: enter, transform: [{ translateY }] }]}>
					{media ?? <View style={[styles.badge, tint(accent)]}><Icon name={icon} size={28} color={accentBright} /></View>}
					<Text style={styles.title} accessibilityRole="header">{title}</Text>
					{text && <Text style={styles.text}>{text}</Text>}
					{children}
				</Animated.View>
			</ScrollView>
			<View style={styles.footer}>{footer}</View>
		</View>
	);
};
