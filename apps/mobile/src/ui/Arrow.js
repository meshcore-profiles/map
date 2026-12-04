import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { surface } from '../theme';

export const ARROW_WIDTH = 14;
export const ARROW_HEIGHT = 7;

const styles = StyleSheet.create({
	arrow: { position: 'absolute' },
});

// The tip of a bubble with the `surface` look, put inside it: above its top edge (up) or under the bottom one, `left` from its inner left edge.
// The slopes alone are stroked: the open side covers the border of the bubble, so both read as one shape.
export const Arrow = ({ up, left }) => (
	<Svg width={ARROW_WIDTH} height={ARROW_HEIGHT} style={[styles.arrow, { left }, up ? { top: -ARROW_HEIGHT } : { bottom: -ARROW_HEIGHT }]}>
		<Path
			d={up ? `M0 ${ARROW_HEIGHT}L${ARROW_WIDTH / 2} 0L${ARROW_WIDTH} ${ARROW_HEIGHT}` : `M0 0L${ARROW_WIDTH / 2} ${ARROW_HEIGHT}L${ARROW_WIDTH} 0`}
			fill={surface.backgroundColor}
			stroke={surface.borderColor}
			strokeWidth={surface.borderWidth}
		/>
	</Svg>
);
