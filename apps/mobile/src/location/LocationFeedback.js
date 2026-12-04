import { Linking, StyleSheet, View } from 'react-native';
import { formatDistance } from '@meshcore-map/core/geo';
import { useI18n } from '../i18n';
import { spacing } from '../theme';
import { Button } from '../ui/Button';
import { ErrorText, Hint } from '../ui/Field';

// The problems only the app settings can solve.
const NEEDS_SETTINGS = ['blocked', 'approximateOnly'];

const styles = StyleSheet.create({
	root: { gap: spacing.sm },
});

const openSystemSettings = () => Linking.openSettings().catch(err => console.warn('System settings not opened:', err.message));

// How a search for the device location is going, or why it did not give what was asked for.
export const LocationFeedback = ({ busy, fix, problem }) => {
	const { t } = useI18n();

	if (busy) {
		return <Hint>{fix?.accuracy ? t('mobile:location.refining', { accuracy: formatDistance(fix.accuracy) }) : t('mobile:location.searching')}</Hint>;
	}

	if (!problem) return null;

	return (
		<View style={styles.root}>
			<ErrorText>{t(`mobile:location.problem.${problem}`)}</ErrorText>
			{NEEDS_SETTINGS.includes(problem) && <Button variant="ghost" icon="settings" label={t('mobile:location.openSettings')} onPress={openSystemSettings} />}
		</View>
	);
};
