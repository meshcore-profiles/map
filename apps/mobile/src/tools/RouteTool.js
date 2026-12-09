import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { buildRouteQuery } from '@meshcore-map/core/links';
import { appendRouteToken, buildRoute, lastRouteNode, lastRouteToken, replaceLastRouteToken, routeTokenForNode } from '@meshcore-map/core/route';
import { useI18n } from '../i18n';
import { useShareLink } from '../state/useShareLink';
import { Button } from '../ui/Button';
import { Field, Hint } from '../ui/Field';
import { ActionRow, ValueRow } from '../ui/Layout';
import { ToolPanel } from '../ui/ToolPanel';
import { colors, typography } from '../theme';
import { NodeSuggestions } from './NodeSuggestions';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { ToolHelp } from './ToolHelp';
import { useMapPicker } from './useMapPicker';
import { useOnMount } from './useOnMount';
import { useOverlayCleanup } from './useOverlayCleanup';

const styles = StyleSheet.create({
	total: typography.title,
	input: { minHeight: 64, textAlignVertical: 'top' },
});

const COLOR = colors.green;

export const RouteTool = ({ ctx }) => {
	const { t } = useI18n();
	const { initial, nodes, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [input, setInput] = useState(initial ?? '');
	const [route, setRoute] = useState(null);
	const [suggesting, setSuggesting] = useState(false);
	const share = useShareLink();

	useOverlayCleanup(setOverlay);

	// fit: whether the camera moves to the route, which would get in the way while it is being tapped together.
	const draw = (text, { fit = true } = {}) => {
		const result = buildRoute(text, nodes);
		setRoute(result);
		setOverlay(buildPathFeatures(result.points, { color: COLOR, labelFor: p => p.label }));
		if (fit && result.points.length > 0) fitTo(boundsOf(result.points));

		return result;
	};

	useOnMount(() => {
		if (initial) draw(initial);
	});

	const showRoute = next => {
		setInput(next);
		setSuggesting(false);
		draw(next, { fit: false });
	};

	useMapPicker(setPicker, point => {
		if (lastRouteNode(input, nodes)?.public_key === point.key) return;

		const token = routeTokenForNode({ adv_name: point.label, public_key: point.key }, nodes);
		showRoute(appendRouteToken(input, token));
	}, { node: true });

	// Suggestions follow the last node of the route only, as a pick replaces it: editing an earlier one offers none.
	const changeInput = next => {
		setSuggesting(lastRouteToken(next) !== lastRouteToken(input));
		setInput(next);
	};

	const clear = () => {
		setInput('');
		setRoute(null);
		setOverlay(null);
	};

	// The link carries what the field says now, drawn first so a route without a single known node is not shared.
	const shareRoute = () => {
		if (draw(input, { fit: false }).points.length > 0) share(buildRouteQuery(input));
	};

	let segmentIndex = 0;

	const footer = (
		<ActionRow>
			<Button grow label={t('route:draw')} disabled={!input.trim()} onPress={() => draw(input)} />
			<Button grow variant="secondary" label={t('common:share')} disabled={!input.trim()} onPress={shareRoute} />
			<Button variant="ghost" label={t('common:clear')} onPress={clear} />
		</ActionRow>
	);

	return (
		<ToolPanel icon="route" title={t('route:title')} onClose={onClose} footer={footer}>
			<Hint>{t('mobile:tools.tapRoute')}</Hint>
			<Field value={input} onChangeText={changeInput} onEndEditing={() => setSuggesting(false)} placeholder={t('route:inputPlaceholder')} accessibilityLabel={t('route:title')} multiline style={styles.input} />
			<NodeSuggestions nodes={nodes} query={suggesting ? lastRouteToken(input) : ''} onSelect={node => showRoute(replaceLastRouteToken(input, routeTokenForNode(node, nodes)))} />
			{route && route.segments.length > 0 && <Text style={styles.total}>{t('route:total', { distance: formatDistance(route.total) })}</Text>}
			{route?.tokens.map((token, i) => {
				if (!token.node) return <ValueRow key={i} error label={token.raw} value={t('route:notFound')} />;

				const segment = route.segments[segmentIndex++];
				return <ValueRow key={i} label={token.node.adv_name} value={segment ? formatDistance(segment.distance) : ''} />;
			})}
			<ToolHelp>{t('route:desc')}</ToolHelp>
		</ToolPanel>
	);
};
