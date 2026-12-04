import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { useNodes, useNodesStatus } from '../state/NodesContext';
import { useTheme } from '../state/ThemeContext';
import { colors, MIN_TOUCH, radius, spacing, surface, typography } from '../theme';
import { Arrow } from '../ui/Arrow';
import { ProgressBar } from '../ui/ProgressBar';
import { Spinner } from '../ui/Spinner';
import { Touchable } from '../ui/Touchable';

const WIDTH = 300;

const styles = StyleSheet.create({
	bubble: { ...surface, width: WIDTH, maxWidth: '100%', borderRadius: radius.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
	pointing: { alignSelf: 'stretch', width: 'auto' },
	// Reading the saved copy has no measurable progress, so the row is all there is.
	reading: { paddingBottom: 0 },
	row: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	label: { ...typography.secondary, flex: 1, color: colors.text },
	percent: { ...typography.action, fontVariant: ['tabular-nums'] },
	cancel: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingLeft: spacing.sm },
});

// The running synchronization of the nodes as a bubble. arrowLeft: makes it as wide as its place and points at what is above it.
export const SyncProgress = ({ arrowLeft }) => {
	const { t } = useI18n();
	const { sync } = useNodes();
	const status = useNodesStatus();
	const { accentBright } = useTheme();
	const downloading = status.phase === 'downloading';
	const pointing = arrowLeft !== undefined;

	return (
		<View style={[styles.bubble, pointing && styles.pointing, !downloading && styles.reading]}>
			<View style={styles.row}>
				{!downloading && <Spinner size={20} color={accentBright} />}
				<Text style={styles.label}>{t(downloading ? 'mobile:loading.downloading' : 'mobile:loading.reading')}</Text>
				{downloading && (
					<>
						<Text style={styles.percent}>{status.progress}%</Text>
						<Touchable style={styles.cancel} onPress={sync.cancel}>
							<Text style={[typography.action, { color: accentBright }]}>{t('common:cancel')}</Text>
						</Touchable>
					</>
				)}
			</View>
			{downloading && <ProgressBar percent={status.progress} />}
			{pointing && <Arrow up left={arrowLeft} />}
		</View>
	);
};
