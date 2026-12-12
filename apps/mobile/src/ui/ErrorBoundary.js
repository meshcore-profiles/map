import { Component, useState, useSyncExternalStore } from 'react';
import { Alert, Platform, StyleSheet, Text } from 'react-native';
import { isReporting, notifyError, reportCrash, reportDelivery, timeZone, utcOffset } from '../bugsnag';
import { APP_VERSION, BUILD, VERSION_CODE } from '../config';
import { getFallbackI18n } from '../i18n';
import { crashStore } from '../state/crashStore';
import { resetSavedSettings } from '../storage/settings';
import { colors, spacing, typography } from '../theme';
import { ErrorState } from './ErrorState';
import { haptics } from './haptics';

const STACK_LIMIT = 4000;
// A crash this soon after a retry means that retrying does not help.
const CRASH_LOOP_MS = 60_000;

const styles = StyleSheet.create({
	lastResort: { ...typography.mono, flex: 1, padding: spacing.xl, paddingTop: spacing.xl * 2, color: colors.text, backgroundColor: colors.bg },
});

const describeError = error => {
	const message = String(error?.message ?? error);
	const stack = String(error?.stack ?? '').slice(0, STACK_LIMIT);

	return stack.includes(message) ? stack : [message, stack].filter(Boolean).join('\n');
};

const describeSystem = () => Platform.OS === 'android' ? `Android ${Platform.constants.Release} (API ${Platform.Version})` : `iOS ${Platform.Version}`;

const describeVersion = () => [`v${APP_VERSION}`, BUILD.commit && `(${BUILD.commit})`].filter(Boolean).join(' ');

const reportStatus = (fatal, delivery) => {
	if (!isReporting()) return 'off';
	if (__DEV__) return 'development';
	// Bugsnag's own handler takes fatal errors and always queues them.
	if (fatal) return 'queued';
	return delivery ?? 'sending';
};

const confirmReset = (t, onReset) => {
	const reset = async () => {
		try {
			await resetSavedSettings();
			onReset();
		} catch (err) {
			console.error('Settings not reset:', err.message);
			Alert.alert(t('mobile:crash.reset.failed'));
		}
	};

	Alert.alert(t('mobile:crash.reset.title'), t('mobile:crash.reset.message'), [
		{ text: t('common:cancel'), style: 'cancel' },
		{ text: t('mobile:crash.reset.confirm'), style: 'destructive', onPress: reset },
	]);
};

const Fallback = ({ error, fatal, componentStack, retriedAt, onRetry }) => {
	const { language, t } = getFallbackI18n();
	const [time] = useState(() => {
		const now = new Date();
		return `${now.toLocaleString(language)} (${timeZone()}, UTC${utcOffset(now)})`;
	});
	const [looping] = useState(() => retriedAt !== null && Date.now() - retriedAt < CRASH_LOOP_MS);
	const delivery = useSyncExternalStore(reportDelivery.subscribe, reportDelivery.get);
	const status = reportStatus(fatal, delivery);
	const { Manufacturer: manufacturer, Model: model } = Platform.constants;

	const sections = [
		{
			title: t('mobile:crash.report.title'),
			rows: [
				{ label: t('mobile:crash.report.reporting'), value: isReporting() ? t('mobile:crash.report.active') : t('mobile:crash.report.inactive') },
				{ label: t('mobile:crash.report.status'), value: t(`mobile:crash.report.${status}`) },
			],
		},
		{
			title: t('mobile:crash.info.title'),
			rows: [
				{ label: t('mobile:crash.info.kind'), value: fatal ? t('mobile:crash.info.fatal') : t('mobile:crash.info.render') },
				{ label: t('mobile:crash.info.time'), value: time },
				{ label: t('mobile:crash.info.app'), value: describeVersion() },
				...VERSION_CODE ? [{ label: t('mobile:crash.info.build'), value: VERSION_CODE }] : [],
				{ label: t('mobile:crash.info.system'), value: describeSystem() },
				...model ? [{ label: t('mobile:crash.info.device'), value: `${manufacturer} ${model}` }] : [],
			],
		},
	];

	const details = [describeError(error), componentStack?.trim().slice(0, STACK_LIMIT)].filter(Boolean).join('\n\n');
	const copyText = [...sections.flatMap(section => section.rows.map(row => `${row.label}: ${row.value}`)), '', details].join('\n');

	return (
		<ErrorState
			title={t('mobile:crash.title')}
			message={t('mobile:crash.text')}
			sections={sections}
			detailsTitle={t('mobile:crash.details')}
			details={details}
			copyText={copyText}
			toggleLabels={{ expand: t('mobile:crash.expand'), collapse: t('mobile:crash.collapse') }}
			copyLabels={{ copy: t('mobile:crash.copy'), copied: t('mobile:crash.copied'), copyFailed: t('mobile:crash.copyFailed') }}
			secondaryAction={looping ? { label: t('mobile:crash.reset.button'), onPress: () => confirmReset(t, onRetry) } : null}
			action={{ label: t('mobile:crash.retry'), onPress: onRetry }}
		/>
	);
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
	state = { error: null, componentStack: null };
	retries = 0;
	retriedAt = null;

	static getDerivedStateFromError = error => ({ error });

	componentDidCatch(error, info) {
		console.error('Unhandled render error:', error?.message, error?.stack, info?.componentStack);
		haptics.crash();
		this.setState({ componentStack: info?.componentStack });
		reportCrash(error, event => event.addMetadata('react', { componentStack: info?.componentStack }));
	}

	retry = () => {
		this.retries += 1;
		this.retriedAt = Date.now();
		crashStore.clearFatal();
		reportDelivery.reset();
		this.setState({ error: null, componentStack: null });
	};

	render() {
		const error = this.state.error ?? this.props.fatal;

		if (!error) return this.props.children;

		return (
			<CrashScreenGuard error={error}>
				<Fallback key={this.retries} retriedAt={this.retriedAt} error={error} fatal={!this.state.error} componentStack={this.state.componentStack} onRetry={this.retry} />
			</CrashScreenGuard>
		);
	}
}

export const ErrorBoundary = ({ children }) => {
	const fatal = useSyncExternalStore(crashStore.subscribe, crashStore.getFatal);

	return <Boundary fatal={fatal}>{children}</Boundary>;
};
