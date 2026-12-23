import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutAnimation, StyleSheet, View } from 'react-native';
import { toastDuration } from '@meshcore-map/core/toast';
import { haptics } from '@mobile/ui/haptics';
import { motionDuration } from '@mobile/ui/motion';
import { spacing } from '../theme';
import { Notice } from './Notice';
import { SwipeUpDismiss } from './SwipeUpDismiss';

const MAX_VISIBLE = 3;
const AFTER_HOLD_MS = 2000;
const HAPTICS = { success: 'success', info: 'info', warning: 'warning', error: 'error' };

const styles = StyleSheet.create({
	viewport: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center', gap: spacing.sm },
});

// The expiry is a point in time, so a toast shown again in another viewport (an overlay opening) does not start over. A lasting one has none (Infinity).
const ToastItem = ({ toast, onDone }) => {
	const [expired, setExpired] = useState(false);
	const timer = useRef(null);

	const expireIn = useCallback(ms => {
		clearTimeout(timer.current);
		if (ms !== Infinity) timer.current = setTimeout(() => setExpired(true), Math.max(0, ms));
	}, []);

	useEffect(() => {
		expireIn(toast.expiresAt - Date.now());
		return () => clearTimeout(timer.current);
	}, [expireIn, toast.expiresAt]);

	return (
		<SwipeUpDismiss
			leaving={expired}
			onDismissed={() => onDone(toast.id)}
			onHold={() => clearTimeout(timer.current)}
			onRelease={() => expireIn(Math.max(toast.expiresAt - Date.now(), AFTER_HOLD_MS))}
		>
			<Notice message={toast.message} status={toast.status} loading={toast.loading} progress={toast.progress} action={toast.action} />
		</SwipeUpDismiss>
	);
};

const ApiContext = createContext({ show: () => null, update: () => null, dismiss: () => null });
const ListContext = createContext({ toasts: [], remove: () => null });

// Module-level, so an id is never reused even if the provider is remounted (a reused id means two children with the same key).
let lastId = 0;

export const ToastProvider = ({ children }) => {
	const [toasts, setToasts] = useState([]);

	// A toast with the same `group` replaces the previous one, so a chain of related events (basemaps failing one after another) shows a single message.
	// A toast vibrates by its status, unless it shows loading or `haptic` is false.
	// Without "duration" the time follows the length of the message; Infinity keeps it until it is dismissed. loading, progress and action are those of Notice.
	const show = useCallback((message, { status = 'success', duration = toastDuration(message), group = null, haptic = true, ...content } = {}) => {
		if (haptic && !content.loading) haptics[HAPTICS[status]]?.();
		const toast = { ...content, id: ++lastId, message, status, group, expiresAt: Date.now() + duration };
		setToasts(current => [...current.filter(item => !group || item.group !== group), toast].slice(-MAX_VISIBLE));

		return toast.id;
	}, []);

	// Changes a toast in place. One already gone (swiped away, replaced) stays gone.
	const update = useCallback((id, patch) => {
		setToasts(current => current.map(toast => toast.id === id ? { ...toast, ...patch } : toast));
	}, []);

	const remove = useCallback(id => {
		const preset = LayoutAnimation.Presets.easeInEaseOut;
		const duration = motionDuration(preset.duration);
		if (duration) LayoutAnimation.configureNext({ ...preset, duration });
		setToasts(current => current.filter(toast => toast.id !== id));
	}, []);

	const api = useMemo(() => ({ show, update, dismiss: remove }), [show, update, remove]);

	const list = useMemo(() => ({ toasts, remove }), [toasts, remove]);

	return (
		<ApiContext.Provider value={api}>
			<ListContext.Provider value={list}>{children}</ListContext.Provider>
		</ApiContext.Provider>
	);
};

// Where notices appear: `children` (messages that stay as long as their cause) and below them the toasts. The screen has one, and so does every overlay,
// since a native modal is drawn above the screen.
export const ToastViewport = ({ top, children }) => {
	const { toasts, remove } = useContext(ListContext);

	return (
		<View pointerEvents="box-none" style={[styles.viewport, { top }]}>
			{children}
			{toasts.map(toast => <ToastItem key={toast.id} toast={toast} onDone={remove} />)}
		</View>
	);
};

export const useToast = () => useContext(ApiContext).show;

export const useToastControls = () => useContext(ApiContext);
