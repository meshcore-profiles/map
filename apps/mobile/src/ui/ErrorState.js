import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, MIN_TOUCH, radius, spacing, typography } from '../theme';
import { Button } from './Button';
import { Chevron } from './Chevron';
import { Icon } from './Icon';
import { Touchable } from './Touchable';

const PREVIEW_LINES = 10;
// Below this height (a phone held sideways) pinned buttons would leave no room for the content.
const PINNED_FOOTER_MIN_HEIGHT = 500;

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: colors.crashBg },
	content: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
	head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
	headText: { flex: 1 },
	title: { ...typography.title, fontSize: 20, lineHeight: 24, color: colors.onAccent },
	message: { ...typography.body, color: colors.onAccent },
	card: { borderRadius: radius.md, backgroundColor: `${colors.shadow}40` },
	row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.md },
	rows: { gap: spacing.sm, paddingVertical: spacing.md },
	rowLabel: { ...typography.secondary, color: colors.onAccent, opacity: 0.75 },
	rowValue: { ...typography.secondary, color: colors.onAccent, fontWeight: '600', flex: 1, textAlign: 'right' },
	details: { borderRadius: radius.md, backgroundColor: `${colors.shadow}40` },
	detailsTitle: { ...typography.action, color: colors.onAccent, padding: spacing.md, borderBottomWidth: 1, borderBottomColor: `${colors.onAccent}33` },
	detailsText: { ...typography.mono, color: colors.onAccent, fontSize: 12, lineHeight: 18, padding: spacing.md },
	toggle: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderTopWidth: 1, borderTopColor: `${colors.onAccent}33` },
	toggleText: { ...typography.action, color: colors.onAccent },
	footer: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
	footerInline: { paddingHorizontal: 0, paddingTop: 0 },
});

const CopyButton = ({ text, labels }) => {
	const [status, setStatus] = useState('copy');

	const copy = async () => {
		try {
			await Clipboard.setStringAsync(text);
			setStatus('copied');
		} catch (err) {
			console.warn('Error details not copied:', err.message);
			setStatus('copyFailed');
		}
	};

	return <Button variant="inverseGhost" icon={status === 'copied' ? 'check' : 'copy'} label={labels[status]} onPress={copy} />;
};

const InfoCard = ({ title, rows }) => (
	<View style={styles.card}>
		<Text style={styles.detailsTitle} accessibilityRole="header">{title}</Text>
		<View style={styles.rows}>
			{rows.map(row => (
				<View key={row.label} style={styles.row} accessible>
					<Text style={styles.rowLabel}>{row.label}</Text>
					<Text style={styles.rowValue}>{row.value}</Text>
				</View>
			))}
		</View>
	</View>
);

const Details = ({ title, text, labels }) => {
	const [expanded, setExpanded] = useState(false);

	return (
		<View style={styles.details}>
			<Text style={styles.detailsTitle}>{title}</Text>
			<Text style={styles.detailsText} numberOfLines={expanded ? undefined : PREVIEW_LINES} selectable>{text}</Text>
			<Touchable style={styles.toggle} onPress={() => setExpanded(current => !current)} accessibilityState={{ expanded }}>
				<Text style={styles.toggleText}>{expanded ? labels.collapse : labels.expand}</Text>
				<Chevron up={expanded} color={colors.onAccent} />
			</Touchable>
		</View>
	);
};

export const ErrorState = ({ title, message, sections, detailsTitle, details, copyText, toggleLabels, copyLabels, secondaryAction, action }) => {
	const insets = useSafeAreaInsets();
	const pinned = useWindowDimensions().height >= PINNED_FOOTER_MIN_HEIGHT;

	const footer = (
		<View style={[styles.footer, !pinned && styles.footerInline]}>
			<CopyButton text={copyText} labels={copyLabels} />
			{secondaryAction && <Button variant="inverseGhost" {...secondaryAction} />}
			<Button variant="inverse" {...action} />
		</View>
	);

	return (
		<View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg, paddingLeft: insets.left, paddingRight: insets.right }]}>
			<StatusBar style="light" />
			<ScrollView contentContainerStyle={styles.content}>
				<View style={styles.head}>
					<Icon name="warning" size={40} color={colors.onAccent} />
					<View style={styles.headText}>
						<Text style={styles.title} accessibilityRole="header">{title}</Text>
						<Text style={styles.message}>{message}</Text>
					</View>
				</View>
				{sections.map(section => <InfoCard key={section.title} {...section} />)}
				<Details title={detailsTitle} text={details} labels={toggleLabels} />
				{!pinned && footer}
			</ScrollView>
			{pinned && footer}
		</View>
	);
};
