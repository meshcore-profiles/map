import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OPENFREEMAP_NAME } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { detailLevel, planOfflineArea } from '@meshcore-map/core/offline-areas';
import { useI18n } from '../i18n';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useTheme } from '../state/ThemeContext';
import { colors, radius, spacing, TOP_BAR_HEIGHT } from '../theme';
import { Button } from '../ui/Button';
import { Field, Hint, Label } from '../ui/Field';
import { DOCKED_MAX_HEIGHT } from '../ui/Sheet';
import { ToolPanel } from '../ui/ToolPanel';
import { useOverlayCleanup } from './useOverlayCleanup';

const MIN_FRAME_HEIGHT = 120;

const styles = StyleSheet.create({
	frame: { position: 'absolute', borderWidth: 3, borderRadius: radius.md },
	warning: { color: colors.amber },
});

const ignoreTap = () => undefined;

const areaFeatures = ({ bounds: [west, south, east, north] }, color) => {
	const ring = [[west, south], [east, south], [east, north], [west, north], [west, south]];

	return [
		{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { kind: 'fill', color, opacity: 0.15 } },
		{ type: 'Feature', geometry: { type: 'LineString', coordinates: ring }, properties: { kind: 'line', color } },
	];
};

// Picking a new offline area: whatever the frame covers gets downloaded. Areas saved before are drawn on the map.
export const OfflineAreaTool = ({ ctx }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const { setOverlay, setPicker, getBoundsWithin, viewVersion, activeBasemap, onClose } = ctx;
	const { areas, start } = useOfflineAreas();
	const download = useOfflineDownload();
	const insets = useSafeAreaInsets();
	const { width, height } = useWindowDimensions();
	const [bounds, setBounds] = useState(undefined);
	const [name, setName] = useState('');

	// Between the search bar and the panel.
	const frame = useMemo(() => {
		const top = insets.top + TOP_BAR_HEIGHT + spacing.sm;

		return { left: spacing.xl, right: width - spacing.xl, top, bottom: Math.max(top + MIN_FRAME_HEIGHT, height * (1 - DOCKED_MAX_HEIGHT) - spacing.md) };
	}, [insets.top, width, height]);

	// A tap on the map must not open a node behind the panel.
	useEffect(() => {
		setPicker({ onMap: ignoreTap, onNode: ignoreTap });

		return () => setPicker(null);
	}, [setPicker]);
	useOverlayCleanup(setOverlay);

	useEffect(() => {
		setOverlay(areas.flatMap(area => areaFeatures(area, accentBright)));
	}, [areas, accentBright, setOverlay]);

	useEffect(() => {
		let canceled = false;
		getBoundsWithin(frame)
			.then(result => !canceled && setBounds(result))
			.catch(err => console.error('Failed to read the map bounds:', err));

		return () => {
			canceled = true;
		};
	}, [frame, viewVersion, getBoundsWithin]);

	const plan = planOfflineArea(bounds);
	const defaultName = t('mobile:offlineAreas.defaultName', { number: areas.length + 1 });

	const startDownload = () => {
		void start({ name: name.trim() || defaultName, bounds, maxZoom: plan.maxZoom });
		onClose();
	};

	return (
		<>
			<View pointerEvents="none" style={[styles.frame, { left: frame.left, top: frame.top, width: frame.right - frame.left, height: frame.bottom - frame.top, borderColor: accentBright }]} />
			<ToolPanel icon="layers" title={t('mobile:offlineAreas.pickTitle')} onClose={onClose}>
				<Hint>{t('mobile:offlineAreas.pickHint')}</Hint>
				{bounds === undefined && <Hint>{t('mobile:offlineAreas.measuring')}</Hint>}
				{bounds !== undefined && !plan && <Hint style={styles.warning}>{t('mobile:offlineAreas.tooLarge')}</Hint>}
				{plan && <Label>{`${t('mobile:offlineAreas.estimate', { size: toMegabytes(plan.bytes) })} · ${t(`mobile:offlineAreas.detail.${detailLevel(plan.maxZoom)}`)}`}</Label>}
				<Field label={t('mobile:offlineAreas.name')} value={name} placeholder={defaultName} onChangeText={setName} maxLength={60} autoCapitalize="sentences" />
				<Button label={t('mobile:offlineAreas.download')} disabled={!plan || Boolean(download)} onPress={startDownload} />
				{download && <Hint>{t('mobile:offlineAreas.busy')}</Hint>}
				{activeBasemap !== OPENFREEMAP_NAME && <Hint>{t('mobile:offlineAreas.pickOtherBasemap')}</Hint>}
				<Hint>{t('mobile:offlineAreas.keepOpen')}</Hint>
			</ToolPanel>
		</>
	);
};
