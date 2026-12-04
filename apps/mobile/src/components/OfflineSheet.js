import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OPENFREEMAP_NAME } from '@meshcore-map/core/basemaps';
import { detailLevel, planOfflineArea } from '@meshcore-map/core/offline-areas';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { useOfflineAreas } from '../state/OfflineAreasContext';
import { useTheme } from '../state/ThemeContext';
import { colors, radius, spacing } from '../theme';
import { Button } from '../ui/Button';
import { useDialog } from '../ui/Dialog';
import { ErrorText, Field, Hint } from '../ui/Field';
import { ActionRow } from '../ui/Layout';
import { Divider, Section } from '../ui/Section';
import { Sheet } from '../ui/Sheet';

const styles = StyleSheet.create({
	track: { height: 8, borderRadius: radius.sm, backgroundColor: colors.panelHover, overflow: 'hidden' },
	bar: { height: '100%' },
	area: { gap: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.sm, padding: spacing.md },
	name: { color: colors.text, fontSize: 16, fontWeight: '600' },
});

const megabytes = bytes => Math.max(1, Math.round(bytes / 1_000_000));

const Progress = ({ percent }) => {
	const { accent } = useTheme();

	return (
		<View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}>
			<View style={[styles.bar, { width: `${Math.min(100, percent)}%`, backgroundColor: accent }]} />
		</View>
	);
};

// getBounds() resolves to the visible part of the map as [west, south, east, north].
export const OfflineSheet = ({ visible, onClose, getBounds, activeBasemap, onUseOpenFreeMap, onShowArea }) => {
	const { t } = useI18n();
	const dialog = useDialog();
	const { areas, savedAt, download, start, resume, pause, remove, reload } = useOfflineAreas();
	const [bounds, setBounds] = useState(null);
	const [name, setName] = useState('');

	useEffect(() => {
		if (!visible) return;

		setName('');
		getBounds().then(setBounds).catch(err => console.error('Failed to read the map bounds:', err));
		reload().catch(err => console.error('Failed to read the offline areas:', err));
	}, [visible, getBounds, reload]);

	const plan = planOfflineArea(bounds);
	const defaultName = t('mobile:offlineAreas.defaultName', { number: areas.length + 1 });

	const confirmRemove = async area => {
		const confirmed = await dialog.confirm({ title: t('mobile:offlineAreas.deleteTitle'), message: t('mobile:offlineAreas.deleteMessage', { name: area.name }), confirmLabel: t('mobile:offlineAreas.delete') });
		if (confirmed) await remove(area.id);
	};

	const renderArea = area => {
		const active = download?.id === area.id;
		const percent = active ? download.percent : area.percent;
		const size = t('mobile:offlineAreas.size', { size: megabytes(active ? download.bytes : area.bytes) });
		const state = area.complete
			? t(`mobile:offlineAreas.detail.${detailLevel(area.maxZoom)}`)
			: t(active ? 'mobile:offlineAreas.downloading' : 'mobile:offlineAreas.incomplete', { percent: Math.floor(percent) });

		return (
			<View key={area.id} style={styles.area}>
				<Text style={styles.name}>{area.name}</Text>
				<Hint>{`${new Date(area.createdAt).toLocaleDateString()} · ${size} · ${state}`}</Hint>
				{!area.complete && <Progress percent={percent} />}
				{active && download.stalled && <ErrorText>{t('mobile:offlineAreas.waiting')}</ErrorText>}
				{!area.complete && (active
					? <Button variant="secondary" label={t('mobile:offlineAreas.pause')} onPress={pause} />
					: <Button variant="secondary" label={t('mobile:offlineAreas.resume')} disabled={Boolean(download)} onPress={() => resume(area.id)} />)}
				<ActionRow>
					<Button grow variant="secondary" label={t('mobile:offlineAreas.show')} onPress={() => onShowArea(area.bounds)} />
					<Button grow variant="ghost" label={t('mobile:offlineAreas.delete')} onPress={() => confirmRemove(area)} />
				</ActionRow>
			</View>
		);
	};

	return (
		<Sheet visible={visible} title={t('mobile:offlineAreas.title')} onClose={onClose}>
			<Hint>{t('mobile:offlineAreas.desc')}</Hint>
			{activeBasemap !== OPENFREEMAP_NAME && (
				<>
					<Hint>{t('mobile:offlineAreas.otherBasemap')}</Hint>
					<Button variant="secondary" label={t('mobile:offlineAreas.useOpenFreeMap')} onPress={onUseOpenFreeMap} />
				</>
			)}

			{canDownloadAreas ? (
				<Section title={t('mobile:offlineAreas.visibleArea')}>
					{plan ? (
						<>
							<Hint>{`${t('mobile:offlineAreas.estimate', { size: megabytes(plan.bytes) })} · ${t(`mobile:offlineAreas.detail.${detailLevel(plan.maxZoom)}`)}`}</Hint>
							<Field label={t('mobile:offlineAreas.name')} value={name} placeholder={defaultName} onChangeText={setName} maxLength={60} autoCapitalize="sentences" />
							<Button label={t('mobile:offlineAreas.download')} disabled={Boolean(download)} onPress={() => start({ name: name.trim() || defaultName, bounds, maxZoom: plan.maxZoom })} />
							<Hint>{t('mobile:offlineAreas.keepOpen')}</Hint>
						</>
					) : bounds && <Hint>{t('mobile:offlineAreas.tooLarge')}</Hint>}
					{download && !download.id && <Hint>{t('mobile:offlineAreas.preparing')}</Hint>}
				</Section>
			) : <Hint>{t('mobile:offlineAreas.unsupported')}</Hint>}

			{areas.length > 0 && (
				<>
					<Divider />
					<Section title={t('mobile:offlineAreas.saved')}>
						{areas.map(renderArea)}
						{savedAt && <Hint>{t('mobile:offlineAreas.dataDate', { date: new Date(savedAt).toLocaleDateString() })}</Hint>}
					</Section>
				</>
			)}
		</Sheet>
	);
};
