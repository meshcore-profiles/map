import { StyleSheet, Text, View } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { useI18n } from '../i18n';
import { card, radius, spacing, typography } from '../theme';

const DOT = 10;

const styles = StyleSheet.create({
	table: { ...card, gap: spacing.sm },
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
	name: { flex: 1.4 },
	title: { flexDirection: 'row', alignItems: 'center', gap: 6 },
	dot: { width: DOT, height: DOT, borderRadius: radius.full },
	label: { ...typography.action, flexShrink: 1 },
	info: typography.caption,
	head: { ...typography.caption, flex: 1, textAlign: 'right' },
	value: { ...typography.action, flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

const COLUMNS = ['max', 'avg', 'min'];

// The ranges of both criteria in one small table. rows: [{ id, stats, color }], color marking the outline of the criterion on the map, if it has one.
export const CoverageResults = ({ rows }) => {
	const { t } = useI18n();

	return (
		<View style={styles.table}>
			<View style={styles.row}>
				<View style={styles.name} />
				{COLUMNS.map(column => <Text key={column} style={styles.head}>{t(`mobile:tools.results.${column}`)}</Text>)}
			</View>
			{rows.map(({ id, stats, color }) => (
				<View key={id} style={styles.row} accessible>
					<View style={styles.name}>
						<View style={styles.title}>
							{color && <View style={[styles.dot, { backgroundColor: color }]} />}
							<Text style={styles.label}>{t(`mobile:tools.results.${id}.title`)}</Text>
						</View>
						<Text style={styles.info}>{t(`mobile:tools.results.${id}.info`)}</Text>
					</View>
					{COLUMNS.map(column => <Text key={column} style={styles.value}>{formatDistance(stats[column])}</Text>)}
				</View>
			))}
		</View>
	);
};
