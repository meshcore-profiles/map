import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { card, colors, radius, spacing, typography } from '../theme';
import { Button } from './Button';
import { Icon } from './Icon';

const BADGE_SIZE = 72;

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: colors.bg },
	content: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.xl, paddingVertical: spacing.xl * 2 },
	head: { alignItems: 'center', gap: spacing.md },
	badge: { width: BADGE_SIZE, height: BADGE_SIZE, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: `${colors.warning}66`, backgroundColor: `${colors.warning}1f` },
	title: { ...typography.title, fontSize: 20, lineHeight: 26, textAlign: 'center' },
	message: { ...typography.secondary, textAlign: 'center' },
	details: { ...card, backgroundColor: colors.panelSolid, gap: spacing.xs },
	detailsTitle: typography.small,
	detailsText: { ...typography.mono, color: colors.text, fontSize: 12, lineHeight: 18 },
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

	return <Button variant="ghost" icon={status === 'copied' ? 'check' : 'copy'} label={labels[status]} onPress={copy} />;
};

export const ErrorState = ({ title, message, detailsTitle, details, copyLabels, action }) => (
	<ScrollView style={styles.root} contentContainerStyle={styles.content}>
		<View style={styles.head}>
			<View style={styles.badge}>
				<Icon name="warning" size={36} color={colors.warning} />
			</View>
			<Text style={styles.title} accessibilityRole="header">{title}</Text>
			<Text style={styles.message}>{message}</Text>
		</View>
		<View style={styles.details}>
			<Text style={styles.detailsTitle}>{detailsTitle}</Text>
			<Text style={styles.detailsText} selectable>{details}</Text>
		</View>
		<CopyButton text={details} labels={copyLabels} />
		<Button {...action} />
	</ScrollView>
);
