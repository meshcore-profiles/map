import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { resolveNodeByQuery } from '@meshcore-map/core/node-utils';
import { buildRoute, splitRouteTokens } from '@meshcore-map/core/route';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Field, Hint } from '../ui/Field';
import { ActionRow, ValueRow } from '../ui/Layout';
import { ToolPanel } from '../ui/ToolPanel';
import { colors, typography } from '../theme';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { ToolHelp } from './ToolHelp';
import { useMapPicker } from './useMapPicker';
import { useOverlayCleanup } from './useOverlayCleanup';

const styles = StyleSheet.create({
	total: typography.title,
	input: { minHeight: 64, textAlignVertical: 'top' },
});

const COLOR = colors.green;

export const RouteTool = ({ ctx }) => {
	const { t } = useI18n();
	const { nodes, setOverlay, setPicker, fitTo, onClose } = ctx;
	const [input, setInput] = useState('');
	const [route, setRoute] = useState(null);

	useOverlayCleanup(setOverlay);

	// fit: whether the camera moves to the route, which would get in the way while it is being tapped together.
	const draw = (text, { fit = true } = {}) => {
		const result = buildRoute(text, nodes);
		setRoute(result);
		setOverlay(buildPathFeatures(result.points, { color: COLOR, labelFor: p => p.label }));
		if (fit && result.points.length > 0) fitTo(boundsOf(result.points));
	};

	// A tapped node is added to the route by its name where that leads back to it, else by the start of its key.
	useMapPicker(setPicker, point => {
		const byName = splitRouteTokens(point.label).length === 1 && resolveNodeByQuery(point.label, nodes)?.public_key === point.key;
		const next = [input.trim(), byName ? point.label : point.key.slice(0, 12)].filter(Boolean).join(' > ');
		setInput(next);
		draw(next, { fit: false });
	}, { node: true });

	const clear = () => {
		setInput('');
		setRoute(null);
		setOverlay(null);
	};

	let segmentIndex = 0;

	const footer = (
		<ActionRow>
			<Button grow label={t('route:draw')} disabled={!input.trim()} onPress={() => draw(input)} />
			<Button variant="ghost" label={t('common:clear')} onPress={clear} />
		</ActionRow>
	);

	return (
		<ToolPanel icon="route" title={t('route:title')} onClose={onClose} footer={footer}>
			<Hint>{t('mobile:tools.tapRoute')}</Hint>
			<Field value={input} onChangeText={setInput} placeholder={t('route:inputPlaceholder')} accessibilityLabel={t('route:title')} multiline style={styles.input} />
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
