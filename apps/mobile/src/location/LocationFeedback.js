import { Linking, StyleSheet, View } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { Button } from '@mobile/ui/Button';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { ErrorText, Hint } from '../ui/Field';

const NEEDS_SETTINGS = ['blocked', 'approximateOnly'];

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
});

const openSystemSettings = () => Linking.openSettings().catch(err => console.warn('System settings not opened:', err.message));

export const LocationFeedback = ({ busy, fix, problem }) => {
	const { t } = useI18n();

	if (busy) {
		return <Hint>{fix?.accuracy ? t('location:refining', { accuracy: formatDistance(fix.accuracy) }) : t('location:searching')}</Hint>;
	}

	if (!problem) return null;

	return (
		<View style={styles.root}>
			<ErrorText>{t(`location:problem.${problem}`)}</ErrorText>
			{NEEDS_SETTINGS.includes(problem) && <Button variant="ghost" icon="settings" label={t('location:openSettings')} onPress={openSystemSettings} />}
		</View>
	);
};
