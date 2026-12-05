import { Children, Fragment, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { card, colors, MIN_TOUCH, spacing, typography } from '../theme';
import { Chevron } from './Chevron';
import { Touchable } from './Touchable';

const styles = StyleSheet.create({
	section: { gap: spacing.md },
	titled: { gap: spacing.sm },
	group: { ...card, gap: spacing.md },
	setting: { gap: spacing.sm },
	settingLabel: typography.label,
	heading: { ...typography.secondary, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
	divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
	stat: { ...card, flexGrow: 1, flexBasis: '30%', gap: 2 },
	statLabel: typography.secondary,
	statValue: typography.title,
	collapseHead: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	collapseTitle: { ...typography.label, flex: 1 },
	collapseSummary: { ...typography.secondary, flexShrink: 1, textAlign: 'right' },
	collapseBody: { gap: spacing.md, paddingBottom: spacing.md },
});

export const Divider = () => <View style={styles.divider} />;

export const Heading = ({ children }) => <Text style={styles.heading} accessibilityRole="header">{children}</Text>;

export const Section = ({ title, children }) => (
	<View style={styles.section}>
		{title && <Heading>{title}</Heading>}
		{children}
	</View>
);

// Related settings on one card under a heading, divided from each other.
export const Group = ({ title, children }) => (
	<View style={styles.titled}>
		<Heading>{title}</Heading>
		<View style={styles.group}>
			{Children.toArray(children).map((child, index) => (
				<Fragment key={child.key}>
					{index > 0 && <Divider />}
					{child}
				</Fragment>
			))}
		</View>
	</View>
);

// A named setting with its control and what belongs to it.
export const Setting = ({ label, children }) => (
	<View style={styles.setting}>
		<Text style={styles.settingLabel}>{label}</Text>
		{children}
	</View>
);

// tone: 'good' | 'bad' colors the value.
export const Stat = ({ label, value, tone }) => (
	<View style={styles.stat}>
		<Text style={styles.statLabel}>{label}</Text>
		<Text style={[styles.statValue, tone === 'bad' && { color: colors.redBright }, tone === 'good' && { color: colors.green }]}>{value}</Text>
	</View>
);

export const Collapsible = ({ title, summary, children }) => {
	const [open, setOpen] = useState(false);

	return (
		<View>
			<Touchable style={styles.collapseHead} onPress={() => setOpen(current => !current)} accessibilityState={{ expanded: open }}>
				<Text style={styles.collapseTitle}>{title}</Text>
				<Text style={styles.collapseSummary}>{summary}</Text>
				<Chevron up={open} />
			</Touchable>
			{open && <View style={styles.collapseBody}>{children}</View>}
		</View>
	);
};
