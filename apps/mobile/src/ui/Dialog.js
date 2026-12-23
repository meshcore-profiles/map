import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button } from '@mobile/ui/Button';
import { useI18n } from '../i18n';
import { radius, spacing, surface, typography } from '../theme';
import { Backdrop, OverlayModal } from './Overlay';

const MAX_WIDTH = 420;
const SIDE_BY_SIDE_MAX_LABEL = 16;

const styles = StyleSheet.create({
	root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
	dialog: { ...surface, width: '100%', maxWidth: MAX_WIDTH, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
	title: typography.title,
	body: { gap: spacing.md },
	message: typography.body,
	row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
	column: { gap: spacing.sm, marginTop: spacing.sm },
});

export const Dialog = ({ visible, title, onClose, children, actions = [] }) => {
	const { t } = useI18n();
	const { height } = useWindowDimensions();
	const stacked = actions.length > 2 || actions.some(action => action.label.length > SIDE_BY_SIDE_MAX_LABEL);
	const ordered = stacked ? [...actions].reverse() : actions;

	return (
		<OverlayModal visible={visible} animationType="fade" onRequestClose={onClose}>
			<View style={styles.root}>
				<Backdrop onPress={onClose} label={t('common:close')} />
				<View style={styles.dialog} accessibilityViewIsModal>
					<Text style={styles.title} accessibilityRole="header">{title}</Text>
					<ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
					{actions.length > 0 && (
						<View style={stacked ? styles.column : styles.row}>
							{ordered.map(action => <Button key={action.label} grow={!stacked} variant={action.variant ?? 'secondary'} label={action.label} onPress={action.onPress} />)}
						</View>
					)}
				</View>
			</View>
		</OverlayModal>
	);
};

export const DialogText = ({ children }) => <Text style={styles.message}>{children}</Text>;

const DialogContext = createContext(null);

export const DialogProvider = ({ children }) => {
	const { t } = useI18n();
	const [queue, setQueue] = useState([]);
	const current = queue[0];

	const open = useCallback(options => new Promise(resolve => {
		setQueue(waiting => [...waiting, { ...options, resolve }]);
	}), []);

	const settle = useCallback(result => {
		current?.resolve(result);
		setQueue(waiting => waiting.filter(dialog => dialog !== current));
	}, [current]);

	const api = useMemo(() => ({
		confirm: ({ title, message, confirmLabel, cancelLabel = t('common:cancel') }) => open({ title, message, confirmLabel, cancelLabel }),
		notify: ({ title, message }) => open({ title, message }),
	}), [open, t]);

	const actions = current?.confirmLabel
		? [{ label: current.cancelLabel, onPress: () => settle(false) }, { label: current.confirmLabel, variant: 'primary', onPress: () => settle(true) }]
		: [{ label: t('common:close'), onPress: () => settle(false) }];

	return (
		<DialogContext.Provider value={api}>
			{children}
			<Dialog visible={Boolean(current)} title={current?.title} onClose={() => settle(false)} actions={actions}>
				<DialogText>{current?.message}</DialogText>
			</Dialog>
		</DialogContext.Provider>
	);
};

export const useDialog = () => useContext(DialogContext);
