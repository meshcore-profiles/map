import { Component, useSyncExternalStore } from 'react';
import { StyleSheet, Text } from 'react-native';
import { notifyError } from '../bugsnag';
import { getFallbackI18n } from '../i18n';
import { crashStore } from '../state/crashStore';
import { colors, spacing, typography } from '../theme';
import { ErrorState } from './ErrorState';

const STACK_LIMIT = 1500;

const styles = StyleSheet.create({
	lastResort: { ...typography.mono, flex: 1, padding: spacing.xl, paddingTop: spacing.xl * 2, color: colors.text, backgroundColor: colors.bg },
});

const describeError = error => {
	const message = String(error?.message ?? error);
	const stack = String(error?.stack ?? '').slice(0, STACK_LIMIT);

	return stack.includes(message) ? stack : [message, stack].filter(Boolean).join('\n');
};

const Fallback = ({ error, onRetry }) => {
	const { t } = getFallbackI18n();

	return <ErrorState title={t('mobile:crash.title')} message={t('mobile:crash.text')} detailsTitle={t('mobile:crash.details')} details={describeError(error)} copyLabels={{ copy: t('mobile:crash.copy'), copied: t('mobile:crash.copied'), copyFailed: t('mobile:crash.copyFailed') }} action={{ label: t('mobile:crash.retry'), onPress: onRetry }} />;
};

// Without this, a failing crash screen would leave the app blank.
class CrashScreenGuard extends Component {
	state = { failed: false };

	static getDerivedStateFromError = () => ({ failed: true });

	componentDidCatch(error) {
		console.error('Crash screen failed:', error?.message, error?.stack);
		notifyError(error);
	}

	render() {
		return this.state.failed ? <Text style={styles.lastResort} selectable>{describeError(this.props.error)}</Text> : this.props.children;
	}
}

class Boundary extends Component {
	state = { error: null };

	static getDerivedStateFromError = error => ({ error });

	componentDidCatch(error, info) {
		console.error('Unhandled render error:', error?.message, error?.stack, info?.componentStack);
		notifyError(error, event => event.addMetadata('react', { componentStack: info?.componentStack }));
	}

	retry = () => {
		crashStore.clearFatal();
		this.setState({ error: null });
	};

	render() {
		const error = this.state.error ?? this.props.fatal;

		if (!error) return this.props.children;

		return (
			<CrashScreenGuard error={error}>
				<Fallback error={error} onRetry={this.retry} />
			</CrashScreenGuard>
		);
	}
}

export const ErrorBoundary = ({ children }) => {
	const fatal = useSyncExternalStore(crashStore.subscribe, crashStore.getFatal);

	return <Boundary fatal={fatal}>{children}</Boundary>;
};
