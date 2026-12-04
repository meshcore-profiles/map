import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { buildRoute } from '@meshcore-map/core/route';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Field, Hint } from '../ui/Field';
import { ActionRow, ValueRow } from '../ui/Layout';
import { ToolPanel } from '../ui/ToolPanel';
import { colors } from '../theme';
import { boundsOf, buildPathFeatures } from './pathFeatures';
import { useOverlayCleanup } from './useOverlayCleanup';

const styles = StyleSheet.create({
	total: { color: colors.text, fontSize: 18, fontWeight: '700' },
	input: { minHeight: 64, textAlignVertical: 'top' },
});

const COLOR = colors.green;

export const RouteTool = ({ ctx }) => {
	const { t } = useI18n();
	const { nodes, setOverlay, fitTo, onClose } = ctx;
	const [input, setInput] = useState('');
	const [route, setRoute] = useState(null);

	useOverlayCleanup(setOverlay);

	const draw = () => {
		const result = buildRoute(input, nodes);
		setRoute(result);
		setOverlay(buildPathFeatures(result.points, { color: COLOR, labelFor: p => p.label }));
		if (result.points.length > 0) fitTo(boundsOf(result.points));
	};

	const clear = () => {
		setInput('');
		setRoute(null);
		setOverlay(null);
	};

	let segmentIndex = 0;

	return (
		<ToolPanel icon="route" title={t('route:title')} onClose={onClose}>
			<Hint>{t('route:desc')}</Hint>
			<Field value={input} onChangeText={setInput} placeholder={t('route:inputPlaceholder')} multiline style={styles.input} />
			<ActionRow>
				<Button grow label={t('route:draw')} disabled={!input.trim()} onPress={draw} />
				<Button grow variant="ghost" label={t('common:clear')} onPress={clear} />
			</ActionRow>
			{route?.tokens.map((token, i) => {
				if (!token.node) return <ValueRow key={i} error label={token.raw} value={t('route:notFound')} />;

				const segment = route.segments[segmentIndex++];
				return <ValueRow key={i} label={token.node.adv_name} value={segment ? formatDistance(segment.distance) : ''} />;
			})}
			{route && route.segments.length > 0 && <Text style={styles.total}>{t('route:total', { distance: formatDistance(route.total) })}</Text>}
		</ToolPanel>
	);
};
