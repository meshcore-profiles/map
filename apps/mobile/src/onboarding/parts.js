import { useContext } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../state/ThemeContext';
import { card, colors, radius, spacing, tint, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { ValueRow } from '../ui/Layout';
import { BackdropContext } from './SetupBackground';

const ICON_BOX = 40;
const BLUR_INTENSITY = 40;

const styles = StyleSheet.create({
	card: { ...card, backgroundColor: colors.panelSolid, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
	blurred: { borderRadius: card.borderRadius, overflow: 'hidden' },
	veil: { padding: card.padding, gap: spacing.md, backgroundColor: `${colors.panelSolid}80` },
	backing: { backgroundColor: colors.panelSolid, borderRadius: radius.md },
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
	icon: { width: ICON_BOX, height: ICON_BOX, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
	text: { flex: 1, gap: 2 },
	title: typography.label,
	info: typography.secondary,
});

// See-through with the backdrop blurred behind it. Over the map, which cannot be sampled, the card is solid. Android below 12 skips the slow blur.
export const InfoCard = ({ children }) => {
	const backdrop = useContext(BackdropContext);

	if (!backdrop) return <View style={styles.card}>{children}</View>;

	return (
		<BlurView style={styles.blurred} tint="dark" intensity={BLUR_INTENSITY} blurMethod="dimezisBlurViewSdk31Plus" blurTarget={backdrop}>
			<View style={styles.veil}>{children}</View>
		</BlurView>
	);
};

// Keeps the setup backdrop from showing through translucent controls.
export const Backing = ({ children }) => <View style={styles.backing}>{children}</View>;

export const InfoRow = ({ icon, title, info }) => {
	const { accent, accentBright } = useTheme();

	return (
		<View style={styles.row}>
			<View style={[styles.icon, tint(accent)]}><Icon name={icon} size={22} color={accentBright} /></View>
			<View style={styles.text}>
				<Text style={styles.title}>{title}</Text>
				{info && <Text style={styles.info}>{info}</Text>}
			</View>
		</View>
	);
};

// Facts as label and value pairs: [[label, value], ...]; a pair without a value is left out.
export const Facts = ({ rows }) => (
	<InfoCard>
		{rows.filter(([, value]) => value != null).map(([label, value]) => <ValueRow key={label} label={label} value={value} />)}
	</InfoCard>
);
