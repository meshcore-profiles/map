import { useState } from 'react';
import { Text } from 'react-native';
import { openLink } from '@mobile/ui/openLink';

export const TextLink = ({ url, color, children }) => {
	const [pressed, setPressed] = useState(false);

	return (
		<Text
			style={{ color, backgroundColor: pressed ? `${color}40` : 'transparent' }}
			accessibilityRole="link"
			suppressHighlighting
			onPressIn={() => setPressed(true)}
			onPressOut={() => setPressed(false)}
			onPress={() => openLink(url)}
		>
			{children}
		</Text>
	);
};
