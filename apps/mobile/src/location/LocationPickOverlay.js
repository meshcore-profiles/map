import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@mobile/ui/Button';
import { haptics } from '@mobile/ui/haptics';
import { Icon } from '@mobile/ui/Icon';
import { useHardwareBack } from '@mobile/ui/useHardwareBack';
import { useI18n } from '../i18n';
import { useTheme } from '../state/ThemeContext';
import { radius, spacing, surface, typography } from '../theme';
import { ActionRow } from '../ui/Layout';

const PIN_SIZE = 44;
// The tip of the map-pin icon is at y = 22 in its 24-unit viewBox.
const PIN_TIP = PIN_SIZE * 22 / 24;

const styles = StyleSheet.create({
	panel: { ...surface, position: 'absolute', left: spacing.md, right: spacing.md, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
	title: typography.title,
	hint: typography.secondary,
	pin: { position: 'absolute', width: PIN_SIZE, height: PIN_SIZE },
});

// Place the panel at the top to keep the map credits visible.
export const LocationPickOverlay = ({ mapRef, ready = true, onConfirm, onCancel }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const insets = useSafeAreaInsets();
	const [size, setSize] = useState(null);
	useHardwareBack(true, onCancel);

	const confirm = async () => {
		const map = mapRef.current;
		if (!map || !size) return;

		try {
			const [lng, lat] = await map.unproject([size.width / 2, size.height / 2]);
			haptics.confirm();
			// The map may report a longitude from a neighboring copy of the world.
			onConfirm({ lat, lon: ((lng + 540) % 360) - 180 });
		} catch (err) {
			console.error('Failed to read the picked point:', err);
		}
	};

	return (
		<View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={event => setSize(event.nativeEvent.layout)}>
			{size && (
				<View pointerEvents="none" style={[styles.pin, { left: size.width / 2 - PIN_SIZE / 2, top: size.height / 2 - PIN_TIP }]}>
					<Icon name="map-pin" size={PIN_SIZE} color={accentBright} />
				</View>
			)}
			<View style={[styles.panel, { top: insets.top + spacing.sm }]}>
				<Text style={styles.title} accessibilityRole="header">{t('location:pickTitle')}</Text>
				<Text style={styles.hint}>{t('location:pickHint')}</Text>
				<ActionRow>
					<Button grow variant="secondary" label={t('common:cancel')} onPress={onCancel} />
					<Button grow label={t('location:confirm')} disabled={!ready} onPress={confirm} />
				</ActionRow>
			</View>
		</View>
	);
};
