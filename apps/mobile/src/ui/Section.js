import { Children, Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chevron } from '@mobile/ui/Chevron';
import { Touchable } from '@mobile/ui/Touchable';
import { card, colors, MIN_TOUCH, spacing, typography } from '../theme';
import { useRememberedState } from './viewMemory';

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

export const Setting = ({ label, children }) => (
	<View style={styles.setting}>
		<Text style={styles.settingLabel}>{label}</Text>
		{children}
	</View>
);

export const Stat = ({ label, value, tone }) => (
	<View style={styles.stat}>
		<Text style={styles.statLabel}>{label}</Text>
		<Text style={[styles.statValue, tone === 'bad' && { color: colors.redBright }, tone === 'good' && { color: colors.green }]}>{value}</Text>
	</View>
);

export const Collapsible = ({ id, title, summary, children }) => {
	const [open, setOpen] = useRememberedState(id && `open:${id}`, false);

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
