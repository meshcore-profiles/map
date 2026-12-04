import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Map as MapView } from '@maplibre/maplibre-react-native';
import { OPENFREEMAP_NAME } from '@meshcore-map/core/basemaps';
import { SITES } from '@meshcore-map/core/sites';
import { ApiKeysSheet } from '../components/ApiKeysSheet';
import { BasemapSheet } from '../components/BasemapSheet';
import { FiltersSheet } from '../components/FiltersSheet';
import { FocusBanner } from '../components/FocusBanner';
import { LegendSheet } from '../components/LegendSheet';
import { MapAttribution } from '../components/MapAttribution';
import { MapControls } from '../components/MapControls';
import { ClientGlyphRasterizer } from '../components/clientGlyphs';
import { MarkerImages } from '../components/MarkerImages';
import { NodeLayer } from '../components/NodeLayer';
import { NodeSheet } from '../components/NodeSheet';
import { NodesNotice } from '../components/NodesNotice';
import { OfflineDownloadNotice } from '../components/OfflineDownloadNotice';
import { OfflineSheet } from '../components/OfflineSheet';
import { OverlayLayer } from '../components/OverlayLayer';
import { SettingsSheet } from '../components/SettingsSheet';
import { StatsSheet } from '../components/StatsSheet';
import { StatusBanner } from '../components/StatusBanner';
import { SystemBarShade } from '../components/SystemBarShade';
import { TopBar } from '../components/TopBar';
import { DEFAULT_VIEW } from '../config';
import { configureMapCache } from '../data/mapCache';
import { disableMapPrefetch } from '../data/mapPrefetch';
import { syncBugsnag } from '../bugsnag';
import { useAppConfig } from '../state/AppConfigContext';
import { useNodes } from '../state/NodesContext';
import { useMapLink } from '../state/useMapLink';
import { useRegionSwitch } from '../state/useRegionSwitch';
import { useSettings } from '../state/SettingsContext';
import { CoverageTool } from '../tools/CoverageTool';
import { MeasureTool } from '../tools/MeasureTool';
import { OfflineAreaTool } from '../tools/OfflineAreaTool';
import { boundsOf } from '../tools/pathFeatures';
import { RouteTool } from '../tools/RouteTool';
import { TerrainTool } from '../tools/TerrainTool';
import { useI18n } from '../i18n';
import { colors, TOP_BAR_HEIGHT } from '../theme';
import { Notice } from '../ui/Notice';
import { ToastViewport, useToast } from '../ui/Toast';
import { useBasemap } from './useBasemap';
import { useMapCamera } from './useMapCamera';
import { useNodeSelection } from './useNodeSelection';
import { usePanels } from './usePanels';
import { useSavedCamera } from './useSavedCamera';
import { useStyleEpoch } from './useStyleEpoch';

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: colors.bg },
	map: { flex: 1 },
	// The native map is light until its style loads; this keeps the dark app background in the meantime.
	curtain: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg },
});

const TOOLS = { measure: MeasureTool, route: RouteTool, terrain: TerrainTool, coverage: CoverageTool, offlineArea: OfflineAreaTool };

export const MapScreen = () => {
	const { settings, update } = useSettings();
	const { nodes, byType, radioOptions, filters, filtered, linkFilters, setLinkFilters, settled, refreshForLink } = useNodes();
	const config = useAppConfig();
	const { region } = settings;

	const { basemaps, mapStyle, attribution, logo, handleStyleFailed, selectBasemap: chooseBasemap, previewBasemap, basemapView } = useBasemap({ config, settings, update });
	const { styleEpoch, handleStyleLoaded } = useStyleEpoch(mapStyle);
	const { savedCamera, handleRegionDidChange } = useSavedCamera();
	// The map waits for the app config (it carries the basemap keys) and for a style that is known to load, so it never starts on an empty or the wrong one.
	const mapReady = savedCamera !== undefined && config !== null && mapStyle !== null;

	const camera = useMapCamera({ mapReady, region, rotateTilt: settings.rotateTilt, launchView: savedCamera });
	const { cameraRef, trackView, flyToView, fitTo, compassPosition } = camera;

	const repeaters = useMemo(() => byType[2] ?? [], [byType]);
	const byKey = useMemo(() => new Map(nodes.map(node => [node.public_key, node])), [nodes]);

	const { sourceRef, selected, focused, clearSelection, clearFocus, setPicker, showNode, focusNodes, handleNodePress, handleMapPress } = useNodeSelection({ cameraRef, byKey, camera });
	const { sheet, openSheet, closeSheet, openBasemapSheet, openLegendSheet, tool, openTool, closeTool, toolsOpen, toggleTools } = usePanels({ onToolOpen: clearSelection });
	const [overlay, setOverlay] = useState(null);

	const { t } = useI18n();
	const showToast = useToast();
	const switchRegion = useRegionSwitch();
	const insets = useSafeAreaInsets();

	// Nodes picked in one region are not on the map of the other. Declared before the link, which may show nodes in the same pass.
	useEffect(() => {
		clearSelection();
		clearFocus();
	}, [region, clearSelection, clearFocus]);

	useMapLink({
		// The native map drops camera moves asked for before its style has loaded, so a link the app was launched with waits for it.
		ready: styleEpoch > 0,
		settled,
		byKey,
		actions: {
			applyFilters: async ({ region: wanted, ...shared }) => {
				closeSheet();
				setLinkFilters(shared);
				if (wanted) await switchRegion(wanted);
			},
			showNode: node => {
				closeSheet();
				closeTool();
				showNode(node);
			},
			showNodes: list => {
				closeSheet();
				closeTool();
				focusNodes(list);
			},
			openTool,
			moveTo: flyToView,
			refreshNodes: refreshForLink,
			reportMissingNode: () => showToast(t(region === 'all' ? 'map:linkedNodeRemoved' : 'map:linkedNodeNotInPoland'), { status: 'warning' }),
		},
	});

	useEffect(() => {
		configureMapCache();
	}, []);

	useEffect(() => {
		if (config) syncBugsnag(config.bugsnagApiKey, settings.errorReporting);
	}, [config, settings.errorReporting]);

	const showRepeaters = useCallback(list => {
		closeSheet();
		focusNodes(list);
	}, [closeSheet, focusNodes]);

	const selectNodeFromStats = useCallback(node => {
		closeSheet();
		showNode(node);
	}, [closeSheet, showNode]);

	const applyFilters = useCallback(next => {
		setLinkFilters(null);
		update({ filters: next });
		if (settings.closeFiltersOnApply) closeSheet();
	}, [setLinkFilters, update, settings.closeFiltersOnApply, closeSheet]);

	const selectBasemap = useCallback(name => {
		chooseBasemap(name);
		closeSheet();
	}, [chooseBasemap, closeSheet]);

	const mapRef = useRef(null);
	// The geographic box under a rectangle of the screen, [west, south, east, north].
	const getBoundsWithin = useCallback(async ({ left, top, right, bottom }) => {
		const map = mapRef.current;
		if (!map) return null;

		const corners = await Promise.all([[left, top], [right, top], [right, bottom], [left, bottom]].map(point => map.unproject(point)));

		return boundsOf(corners.map(([lng, lat]) => ({ lng, lat })));
	}, []);
	// Counts the camera moves while an offline area is being picked, so its size follows the map.
	const [viewVersion, setViewVersion] = useState(0);
	const picking = tool?.id === 'offlineArea';
	const onRegionDidChange = useCallback(event => {
		handleRegionDidChange(event);
		trackView(event);
		if (picking) setViewVersion(version => version + 1);
	}, [handleRegionDidChange, trackView, picking]);
	const pickOfflineArea = useCallback(() => openTool('offlineArea'), [openTool]);
	const openOfflineSheet = useCallback(() => openSheet('offline'), [openSheet]);
	const openKeysSheet = useCallback(() => openSheet('keys'), [openSheet]);
	// Saved areas are drawn on OpenFreeMap only, so showing them replaces the user's map, which is said out loud.
	const switchToOfflineMap = useCallback(() => {
		if (basemapView.own === OPENFREEMAP_NAME) return;

		chooseBasemap(OPENFREEMAP_NAME);
		showToast(t('mobile:offlineAreas.switched'), { status: 'info', group: 'basemap' });
	}, [basemapView.own, chooseBasemap, showToast, t]);
	const showArea = useCallback(bounds => {
		switchToOfflineMap();
		closeSheet();
		fitTo(bounds);
	}, [switchToOfflineMap, closeSheet, fitTo]);

	const toolContext = useMemo(() => ({ initial: tool?.initial ?? null, nodes, config, coverageStyle: settings.coverageStyle, defaultRadio: SITES[region].defaultRadio, setOverlay, setPicker, fitTo, getBoundsWithin, viewVersion, basemap: basemapView, previewBasemap, onClose: closeTool }), [tool, nodes, config, settings.coverageStyle, region, setOverlay, setPicker, fitTo, getBoundsWithin, viewVersion, basemapView, previewBasemap, closeTool]);
	const ActiveTool = tool ? TOOLS[tool.id] : null;
	const view = DEFAULT_VIEW[region];
	// Cluster options are fixed when the native source is created, so a new clustering zoom needs a new source, just like a new style does.
	const nodeScope = `${styleEpoch}-${filters.clusteringZoom}`;

	return (
		<View style={styles.root}>
			{mapReady && (
				<MapView ref={mapRef} style={styles.map} mapStyle={mapStyle} logo={false} attribution={false} compass={settings.rotateTilt} compassPosition={compassPosition} onWillStartLoadingMap={disableMapPrefetch} onDidFinishLoadingStyle={handleStyleLoaded} touchRotate={settings.rotateTilt} touchPitch={settings.rotateTilt} onPress={handleMapPress} onRegionDidChange={onRegionDidChange} onDidFailLoadingMap={handleStyleFailed}>
					<Camera ref={cameraRef} initialViewState={savedCamera ?? { center: view.center, zoom: view.zoom }} />
					{styleEpoch > 0 && <MarkerImages key={`images-${styleEpoch}`} />}
					{styleEpoch > 0 && <NodeLayer key={`nodes-${nodeScope}`} scope={nodeScope} nodes={focused ?? filtered} selected={selected} clusteringZoom={filters.clusteringZoom} sourceRef={sourceRef} onPress={handleNodePress} />}
					{styleEpoch > 0 && overlay && <OverlayLayer key={`overlay-${styleEpoch}`} scope={styleEpoch} features={overlay} />}
				</MapView>
			)}
			<ClientGlyphRasterizer nodes={focused ?? filtered} />
			<NodesNotice />
			{mapReady && styleEpoch === 0 && <View pointerEvents="none" style={styles.curtain} />}
			<SystemBarShade />
			{mapReady && <MapAttribution html={attribution} logo={logo} />}

			<TopBar nodes={filtered} filters={filters} onSelectNode={showNode} onOpenSheet={openSheet} />

			{!ActiveTool && !selected && (
				<MapControls region={region} showAddButton={settings.showAddButton} features={config?.features} toolsOpen={toolsOpen} onToggleTools={toggleTools} onOpenTool={openTool} onOpenBasemap={openBasemapSheet} onOpenLegend={openLegendSheet} />
			)}

			{ActiveTool && <ActiveTool key={tool.session} ctx={toolContext} />}

			<NodeSheet node={selected && !tool ? selected : null} onClose={clearSelection} />

			<ToastViewport top={insets.top + TOP_BAR_HEIGHT}>
				<StatusBanner />
				<OfflineDownloadNotice onOpen={openOfflineSheet} />
				{focused && <FocusBanner count={focused.length} onClose={clearFocus} />}
				{linkFilters && <Notice message={t('mobile:link.filtersApplied')} action={{ label: t('filters:restore'), onPress: () => setLinkFilters(null) }} />}
			</ToastViewport>

			{sheet === 'filters' && (
				<FiltersSheet visible filters={filters} byType={byType} radioOptions={radioOptions} total={nodes.length} onApply={applyFilters} onClose={closeSheet} />
			)}
			<StatsSheet visible={sheet === 'stats'} onClose={closeSheet} nodes={nodes} repeaters={repeaters} onSelectNode={selectNodeFromStats} onShowOnMap={showRepeaters} />
			<BasemapSheet visible={sheet === 'basemap'} onClose={closeSheet} basemaps={basemaps} view={basemapView} onSelect={selectBasemap} onOpenOffline={openOfflineSheet} onOpenKeys={openKeysSheet} />
			<OfflineSheet visible={sheet === 'offline'} onClose={closeSheet} activeBasemap={basemapView.own} onPickArea={pickOfflineArea} onShowArea={showArea} onSwitchMap={switchToOfflineMap} />
			{sheet === 'keys' && <ApiKeysSheet visible onClose={openBasemapSheet} />}
			<LegendSheet visible={sheet === 'legend'} onClose={closeSheet} />
			<SettingsSheet visible={sheet === 'settings'} onClose={closeSheet} />
		</View>
	);
};
