import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OPENFREEMAP_NAME } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { detailLevel, MAX_DETAIL_ZOOM, OFFLINE_DOWNLOAD, planOfflineArea } from '@meshcore-map/core/offline-areas';
import { useI18n } from '../i18n';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useTheme } from '../state/ThemeContext';
import { card, colors, radius, spacing, TOP_BAR_HEIGHT } from '../theme';
import { Button } from '../ui/Button';
import { ErrorText, Field, Hint } from '../ui/Field';
import { ValueRow } from '../ui/Layout';
import { ProgressBar } from '../ui/ProgressBar';
import { DOCKED_MAX_HEIGHT } from '../ui/Sheet';
import { ToolPanel } from '../ui/ToolPanel';
import { useOverlayCleanup } from './useOverlayCleanup';

const MIN_FRAME_HEIGHT = 120;

const styles = StyleSheet.create({
	frame: { position: 'absolute', borderWidth: 3, borderRadius: radius.md },
	card: { ...card, gap: spacing.sm },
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

// Picking a new offline area: whatever the frame covers gets downloaded. Areas saved before are drawn on the map. Only OpenFreeMap can be saved, so it
// is shown while picking, whatever map the user has; theirs comes back on closing.
export const OfflineAreaTool = ({ ctx }) => {
	const { t } = useI18n();
	const { accentBright } = useTheme();
	const { setOverlay, setPicker, getBoundsWithin, viewVersion, basemap, previewBasemap, onClose } = ctx;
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
		previewBasemap(OPENFREEMAP_NAME);

		return () => previewBasemap(null);
	}, [previewBasemap]);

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
	// A failed OpenFreeMap leaves another map under the frame, and its download would fail as well.
	const mapFailed = Boolean(basemap.failures[OPENFREEMAP_NAME]);
	const mapLoading = !mapFailed && (basemap.active !== OPENFREEMAP_NAME || basemap.loading);

	const startDownload = () => {
		void start({ name: name.trim() || defaultName, bounds, maxZoom: plan.maxZoom });
		onClose();
	};

	const renderSize = () => {
		if (bounds === undefined) return <Hint>{t('mobile:offlineAreas.measuring')}</Hint>;
		if (!plan) return <Hint style={styles.warning}>{t('mobile:offlineAreas.tooLarge')}</Hint>;

		return (
			<>
				<ValueRow label={t('mobile:offlineAreas.sizeLabel')} value={t('mobile:offlineAreas.estimate', { size: toMegabytes(plan.bytes), limit: toMegabytes(OFFLINE_DOWNLOAD.maxBytes) })} />
				<ProgressBar percent={plan.bytes / OFFLINE_DOWNLOAD.maxBytes * 100} />
				<ValueRow label={t('mobile:offlineAreas.detailLabel')} value={t(`mobile:offlineAreas.detail.${detailLevel(plan.maxZoom)}`)} />
				{plan.maxZoom < MAX_DETAIL_ZOOM && <Hint>{t('mobile:offlineAreas.zoomForDetail')}</Hint>}
			</>
		);
	};

	const footer = (
		<>
			{mapFailed && <ErrorText>{t('mobile:offlineAreas.mapFailed')}</ErrorText>}
			{download && <Hint>{t('mobile:offlineAreas.busy')}</Hint>}
			{mapFailed
				? <Button label={t('mobile:offlineAreas.retry')} onPress={() => previewBasemap(OPENFREEMAP_NAME)} />
				: <Button label={t('mobile:offlineAreas.download')} disabled={!plan || Boolean(download)} onPress={startDownload} />}
		</>
	);

	return (
		<>
			<View pointerEvents="none" style={[styles.frame, { left: frame.left, top: frame.top, width: frame.right - frame.left, height: frame.bottom - frame.top, borderColor: accentBright }]} />
			<ToolPanel icon="layers" title={t('mobile:offlineAreas.pickTitle')} onClose={onClose} footer={footer}>
				<Hint>{t('mobile:offlineAreas.pickHint')}</Hint>
				<View style={styles.card}>{renderSize()}</View>
				<Hint>{basemap.own === OPENFREEMAP_NAME ? t('mobile:offlineAreas.mapNote') : t('mobile:offlineAreas.mapNoteReturns', { map: basemap.own })}</Hint>
				{mapLoading && <Hint>{t('mobile:offlineAreas.mapLoading')}</Hint>}
				<Field label={t('mobile:offlineAreas.name')} value={name} placeholder={defaultName} onChangeText={setName} maxLength={60} autoCapitalize="sentences" />
				{areas.length > 0 && <Hint>{t('mobile:offlineAreas.savedFrames')}</Hint>}
				<Hint>{t('mobile:offlineAreas.keepOpen')}</Hint>
			</ToolPanel>
		</>
	);
};
