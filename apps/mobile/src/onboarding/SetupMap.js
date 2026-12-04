import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Map as MapView } from '@maplibre/maplibre-react-native';
import { toMaplibreView } from '@meshcore-map/core/sites';
import { MapAttribution } from '../components/MapAttribution';
import { OverlayLayer } from '../components/OverlayLayer';
import { SystemBarShade } from '../components/SystemBarShade';
import { DEFAULT_VIEW } from '../config';
import { disableMapPrefetch } from '../data/mapPrefetch';
import { LocationMarker } from '../location/LocationMarker';
import { LocationPickOverlay } from '../location/LocationPickOverlay';
import { NO_PADDING } from '../screens/useMapCamera';
import { useStyleEpoch } from '../screens/useStyleEpoch';
import { useAppConfig } from '../state/AppConfigContext';
import { useSettings } from '../state/SettingsContext';
import { useTheme } from '../state/ThemeContext';
import { colors, spacing } from '../theme';
import { areaFeatures } from '../tools/pathFeatures';

// Leave room to see the surrounding area when centering on the user's location.
const PLACE_ZOOM = 12;
const MOVE_MS = 900;
// The map credits sit right above the panel; the fitted area has to end above them.
const CREDITS_HEIGHT = spacing.xl;

const styles = StyleSheet.create({
	map: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg },
	// The native map is light until its style loads.
	curtain: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg },
});

// Fit the offline area or the user's location in the part of the map above the setup panel.
// covered is the height of the bottom panel. position is the place as followed right now: the marker shows it, while the camera moves only for the saved one.
export const SetupMap = ({ basemap: { mapStyle, attribution, logo, handleStyleFailed }, position, area, covered, picking, onPick, onCancelPick }) => {
	const { settings } = useSettings();
	const config = useAppConfig();
	const insets = useSafeAreaInsets();
	const { accentBright } = useTheme();
	const { styleEpoch, handleStyleLoaded } = useStyleEpoch(mapStyle);
	const mapRef = useRef(null);
	const cameraRef = useRef(null);
	const { location, region } = settings;
	const ready = config !== null && mapStyle !== null;
	const loaded = styleEpoch > 0;

	const view = useMemo(() => location ? toMaplibreView({ ...location, zoom: PLACE_ZOOM }) : DEFAULT_VIEW[region], [location, region]);
	const overlay = useMemo(() => area && areaFeatures(area, accentBright), [area, accentBright]);

	// What the camera was last moved to, and whether the user has moved the map away since.
	const framed = useRef(null);
	const movedByUser = useRef(false);

	// MapLibre ignores camera moves until the style has loaded.
	// A panel changing its height fits the same target again, unless the user has moved the map: that choice stays until there is a new target.
	useEffect(() => {
		if (!loaded || picking) return;

		const target = area ?? view;
		if (framed.current === target && movedByUser.current) return;

		framed.current = target;
		movedByUser.current = false;
		const padding = { top: insets.top + spacing.xl, bottom: covered + CREDITS_HEIGHT + spacing.xl, left: spacing.xl, right: spacing.xl };
		if (area) cameraRef.current?.fitBounds(area, { padding, duration: MOVE_MS });
		else cameraRef.current?.flyTo({ center: view.center, zoom: view.zoom, padding, duration: MOVE_MS });
	}, [loaded, picking, area, view, covered, insets.top]);

	// Clear the camera padding once when entering pick mode so the pin aligns with the map center.
	const centerForPicking = useEffectEvent(() => cameraRef.current?.easeTo({ center: view.center, zoom: view.zoom, padding: NO_PADDING, duration: 300 }));
	useEffect(() => {
		if (!loaded || !picking) return;

		// Leaving the picking fits the target again.
		framed.current = null;
		centerForPicking();
	}, [loaded, picking]);

	const press = event => {
		if (picking) cameraRef.current?.easeTo({ center: event.nativeEvent.lngLat, padding: NO_PADDING, duration: 300 });
	};

	const noteUserMove = event => {
		if (event.nativeEvent.userInteraction) movedByUser.current = true;
	};

	return (
		<>
			{ready && (
				<MapView ref={mapRef} style={styles.map} mapStyle={mapStyle} logo={false} attribution={false} compass={false} touchRotate={false} touchPitch={false} onWillStartLoadingMap={disableMapPrefetch} onDidFinishLoadingStyle={handleStyleLoaded} onDidFailLoadingMap={handleStyleFailed} onPress={press} onRegionDidChange={noteUserMove}>
					<Camera ref={cameraRef} initialViewState={{ center: view.center, zoom: view.zoom }} />
					{loaded && overlay && !picking && <OverlayLayer key={`overlay-${styleEpoch}`} scope={`setup-${styleEpoch}`} features={overlay} />}
					{loaded && position && !picking && <LocationMarker key={`location-${styleEpoch}`} scope={`setup-${styleEpoch}`} position={position} />}
				</MapView>
			)}
			{!loaded && <View pointerEvents="none" style={styles.curtain} />}
			<SystemBarShade />
			{ready && <MapAttribution html={attribution} logo={logo} offset={picking ? 0 : covered} right={spacing.sm} />}
			{picking && <LocationPickOverlay mapRef={mapRef} ready={loaded} onConfirm={onPick} onCancel={onCancelPick} />}
		</>
	);
};
