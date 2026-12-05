import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SITES } from '@meshcore-map/core/sites';
import { useI18n } from '../i18n';
import { spacing, TOP_BAR_HEIGHT } from '../theme';
import { Fab, FAB_SIZE } from '../ui/Fab';
import { openLink } from '../ui/openLink';

const OPEN_MS = 160;
const OPEN_SHIFT = 16;
// The buttons of the stack besides the tools.
const BASE_FABS = 4;

const styles = StyleSheet.create({
	// Aligned to the right, so a wider group of tools leaves the other buttons where they are.
	fabStack: { position: 'absolute', right: spacing.md, alignItems: 'flex-end', gap: spacing.sm },
	tools: { gap: spacing.sm },
	toolGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', width: 2 * FAB_SIZE + spacing.sm },
});

const TOOL_FABS = [
	{ id: 'terrain', icon: 'terrain', title: 'terrain:toggleTooltip' },
	{ id: 'coverage', icon: 'coverage', title: 'coverage:toggleTooltip' },
	{ id: 'route', icon: 'route', title: 'route:toggleTooltip' },
	{ id: 'measure', icon: 'ruler', title: 'measure:toggleTooltip' },
];

// The tools slide out of the button that opens them. compact: two columns, for a window too low for one.
const Tools = ({ tools, compact, onOpenTool }) => {
	const { t } = useI18n();
	const [shown] = useState(() => new Animated.Value(0));

	useEffect(() => {
		Animated.timing(shown, { toValue: 1, duration: OPEN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
	}, [shown]);

	const translateY = shown.interpolate({ inputRange: [0, 1], outputRange: [OPEN_SHIFT, 0] });

	return (
		<Animated.View style={[styles.tools, compact && styles.toolGrid, { opacity: shown, transform: [{ translateY }] }]}>
			{tools.map(tool => <Fab key={tool.id} icon={tool.icon} label={t(tool.title)} onPress={() => onOpenTool(tool.id)} />)}
		</Animated.View>
	);
};

export const MapControls = ({ region, features, showAddButton, toolsOpen, onToggleTools, onOpenTool, onOpenBasemap, onOpenLegend, onShowLocation }) => {
	const { t } = useI18n();
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const bottom = insets.bottom + spacing.md;
	const tools = TOOL_FABS.filter(tool => features?.[tool.id] !== false);
	const fabs = tools.length + BASE_FABS + (showAddButton ? 1 : 0);
	// Whether one column of all the buttons fits under the search bar.
	const compact = fabs * (FAB_SIZE + spacing.sm) > height - insets.top - TOP_BAR_HEIGHT - bottom;

	return (
		<View style={[styles.fabStack, { bottom }]}>
			{toolsOpen && <Tools tools={tools} compact={compact} onOpenTool={onOpenTool} />}
			<Fab icon={toolsOpen ? 'close' : 'wrench'} label={t('settings:tabs.tools.label')} onPress={onToggleTools} />
			<Fab icon="info" label={t('legend:toggleTooltip')} onPress={onOpenLegend} />
			<Fab icon="layers" label={t('basemap:change')} onPress={onOpenBasemap} />
			<Fab icon="locate" label={t('location:title')} onPress={onShowLocation} />
			{showAddButton && <Fab primary icon="plus" label={t('map:addNodeTooltip')} onPress={() => openLink(SITES[region].addNodeUrl)} />}
		</View>
	);
};
