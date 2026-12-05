import { useContext } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../state/ThemeContext';
import { card, colors, radius, spacing, tint, typography } from '../theme';
import { Icon } from '../ui/Icon';
import { ValueRow } from '../ui/Layout';
import { BackdropContext } from './SetupBackground';

const ICON_BOX = 40;
const BLUR_INTENSITY = 40;
// Android divides the intensity by this to get the blur radius (4 by default); the darkness of the tint stays.
const BLUR_REDUCTION = 6;

const styles = StyleSheet.create({
	surface: { borderRadius: card.borderRadius, overflow: 'hidden' },
	solid: { backgroundColor: colors.bg },
	content: { padding: card.padding, gap: spacing.md },
	row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
	icon: { width: ICON_BOX, height: ICON_BOX, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
	image: { width: ICON_BOX, height: ICON_BOX },
	text: { flex: 1 },
	title: { ...typography.label, lineHeight: 20 },
	info: { ...typography.secondary, lineHeight: 18 },
});

// Let the surface show through a control's background and border.
export const clear = { backgroundColor: 'transparent', borderColor: 'transparent' };

// Cards over the map use an opaque background. Other cards use a black tint and blur the backdrop on supported devices.
export const Surface = ({ children }) => {
	const backdrop = useContext(BackdropContext);

	if (!backdrop) return <View style={[styles.surface, styles.solid]}>{children}</View>;

	return <BlurView style={styles.surface} tint="systemChromeMaterialDark" intensity={BLUR_INTENSITY} blurReductionFactor={BLUR_REDUCTION} blurMethod="dimezisBlurViewSdk31Plus" blurTarget={backdrop}>{children}</BlurView>;
};

export const InfoCard = ({ children }) => <Surface><View style={styles.content}>{children}</View></Surface>;

// image: shown as it is in place of the icon, such as the marker of a node.
export const InfoRow = ({ icon, image, title, info }) => {
	const { accent, accentBright } = useTheme();

	return (
		<View style={styles.row}>
			{image
				? <Image source={image} style={styles.image} />
				: <View style={[styles.icon, tint(accent)]}><Icon name={icon} size={22} color={accentBright} /></View>}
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
