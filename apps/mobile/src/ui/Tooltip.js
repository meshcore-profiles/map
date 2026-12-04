import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { colors, radius, spacing, surface, typography } from '../theme';
import { haptics } from './haptics';
import { Backdrop, OverlayModal } from './Overlay';
import { Touchable } from './Touchable';

const ARROW_WIDTH = 14;
const ARROW_HEIGHT = 7;
// Between the element and the bubble: the arrow and a little air before its tip.
const GAP = ARROW_HEIGHT + 2;
const MIN_ROOM_ABOVE = 56;
const HIDE_AFTER_MS = 3000;

const styles = StyleSheet.create({
	bubble: { ...surface, position: 'absolute', maxWidth: 260, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
	text: { ...typography.caption, color: colors.text },
	arrow: { position: 'absolute' },
});

// The tip of the bubble, put inside it: above its top edge (up) or under the bottom one. The slopes alone are stroked: the open side covers the border
// of the bubble, so both read as one shape.
const Arrow = ({ up, left }) => (
	<Svg width={ARROW_WIDTH} height={ARROW_HEIGHT} style={[styles.arrow, { left }, up ? { top: -ARROW_HEIGHT } : { bottom: -ARROW_HEIGHT }]}>
		<Path
			d={up ? `M0 ${ARROW_HEIGHT}L${ARROW_WIDTH / 2} 0L${ARROW_WIDTH} ${ARROW_HEIGHT}` : `M0 0L${ARROW_WIDTH / 2} ${ARROW_HEIGHT}L${ARROW_WIDTH} 0`}
			fill={surface.backgroundColor}
			stroke={surface.borderColor}
			strokeWidth={surface.borderWidth}
		/>
	</Svg>
);

// Above the element, below it when there is no room, with the arrow at its middle even when the screen edge pushes the bubble aside.
// Mounted only while shown; it stays invisible until its width is measured.
const Bubble = ({ text, anchor, onClose }) => {
	const insets = useSafeAreaInsets();
	const { width: windowWidth, height: windowHeight } = useWindowDimensions();
	const [width, setWidth] = useState(null);

	useEffect(() => {
		const timer = setTimeout(onClose, HIDE_AFTER_MS);
		return () => clearTimeout(timer);
	}, [onClose]);

	const below = anchor.y - insets.top < MIN_ROOM_ABOVE;
	const center = anchor.x + anchor.width / 2;
	const left = width === null ? 0 : Math.min(Math.max(center - width / 2, spacing.sm), windowWidth - width - spacing.sm);
	const arrowLeft = width === null ? 0 : Math.min(Math.max(center - left - ARROW_WIDTH / 2, radius.sm), width - radius.sm - ARROW_WIDTH) - surface.borderWidth;
	const position = below ? { top: anchor.y + anchor.height + GAP } : { bottom: windowHeight - anchor.y + GAP };

	return (
		<OverlayModal animationType="fade" onRequestClose={onClose}>
			<Backdrop dimmed={false} onPress={onClose} label={text} />
			<View style={[styles.bubble, position, { left, opacity: width === null ? 0 : 1 }]} pointerEvents="none" onLayout={event => setWidth(event.nativeEvent.layout.width)} accessibilityLiveRegion="polite">
				<Text style={styles.text}>{text}</Text>
				<Arrow up={below} left={arrowLeft} />
			</View>
		</OverlayModal>
	);
};

// The touch counterpart of a browser's "title" tooltip. Without onPress a tap shows it (an element that does nothing on its own, like a radio parameter chip);
// with onPress the action stays on tap and the tooltip moves to a long press. Style may be a function, like on Pressable.
export const Tooltip = ({ text, onPress, children, ...props }) => {
	const ref = useRef(null);
	const [anchor, setAnchor] = useState(null);
	const close = useCallback(() => setAnchor(null), []);

	const show = () => {
		haptics.select();
		ref.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
	};

	return (
		<>
			<Touchable ref={ref} collapsable={false} haptic={onPress ? 'tap' : null} onPress={onPress ?? show} onLongPress={onPress ? show : undefined} accessibilityHint={onPress ? undefined : text} {...props}>
				{children}
			</Touchable>
			{anchor && <Bubble text={text} anchor={anchor} onClose={close} />}
		</>
	);
};
