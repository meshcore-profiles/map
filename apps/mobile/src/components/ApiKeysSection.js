import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { API_KEY_PROVIDERS, sanitizeApiKey } from '@meshcore-map/core/basemaps';
import { useI18n } from '../i18n';
import { useSettings } from '../state/SettingsContext';
import { Button } from '../ui/Button';
import { ErrorText, Field, Hint } from '../ui/Field';
import { Setting } from '../ui/Section';
import { haptics } from '../ui/haptics';
import { useToast } from '../ui/Toast';
import { openLink } from '../ui/openLink';
import { colors, spacing, typography } from '../theme';

const styles = StyleSheet.create({
	root: { gap: spacing.md },
	// Not the accent color: the red one of the Polish theme would read as an error.
	getKey: { ...typography.secondary, color: colors.blue, textDecorationLine: 'underline' },
});

// Only for the providers whose maps the app offers.
const PROVIDERS = API_KEY_PROVIDERS.filter(provider => provider.fitsTileCache);

const fromSettings = apiKeys => Object.fromEntries(PROVIDERS.map(({ id }) => [id, apiKeys[id] ?? '']));

// Own keys for the maps that need one. They replace the keys the server hands out (a shared key can run out of its quota) and stay on the device.
export const ApiKeysSection = () => {
	const { t } = useI18n();
	const showToast = useToast();
	const { settings, update } = useSettings();
	const [drafts, setDrafts] = useState(() => fromSettings(settings.apiKeys));
	const [invalid, setInvalid] = useState({});

	// The settings are read asynchronously, so the saved keys arrive after the first render.
	useEffect(() => {
		setDrafts(fromSettings(settings.apiKeys));
	}, [settings.apiKeys]);

	const changed = PROVIDERS.some(({ id }) => drafts[id].trim() !== (settings.apiKeys[id] ?? ''));

	const save = () => {
		const next = {};
		const errors = {};
		for (const { id } of PROVIDERS) {
			const value = drafts[id].trim();
			const key = sanitizeApiKey(value);
			if (key) next[id] = key;
			else if (value) errors[id] = true;
		}

		setInvalid(errors);
		if (Object.keys(errors).length) {
			haptics.error();
			return;
		}

		update({ apiKeys: next });
		haptics.success();
		showToast(t('settings:apiKeysSaved'), { status: 'success' });
	};

	return (
		<View style={styles.root}>
			<Hint>{t('settings:apiKeysDesc')}</Hint>
			{PROVIDERS.map(({ id, name, url }) => (
				<Setting key={id} label={name}>
					<Field
						value={drafts[id]}
						onChangeText={value => setDrafts(current => ({ ...current, [id]: value }))}
						placeholder={t('mobile:settings.keyPlaceholder')}
						accessibilityLabel={name}
						maxLength={512}
						spellCheck={false}
						autoComplete="off"
						importantForAutofill="no"
					/>
					{invalid[id]
						? <ErrorText>{t('settings:apiKeysInvalid')}</ErrorText>
						: settings.apiKeys[id] && drafts[id].trim() === settings.apiKeys[id] ? <Hint>{t('settings:apiKeysActive')}</Hint> : null}
					<Text style={styles.getKey} onPress={() => openLink(url)} accessibilityRole="link">{t('settings:apiKeysGet')}</Text>
				</Setting>
			))}
			<Button variant="secondary" label={t('settings:apiKeysSave')} disabled={!changed} onPress={save} />
		</View>
	);
};
