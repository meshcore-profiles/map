import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OPENFREEMAP_NAME } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { detailLevel, OFFLINE_DOWNLOAD, reachesSizeLimit } from '@meshcore-map/core/offline-areas';
import { AMBIENT_CACHE_BYTES } from '../data/mapCache';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useCacheUsage } from '../state/useCacheUsage';
import { card, colors, spacing, typography } from '../theme';
import { Button } from '../ui/Button';
import { useDialog } from '../ui/Dialog';
import { ErrorText, Hint } from '../ui/Field';
import { ActionRow, ValueRow } from '../ui/Layout';
import { ProgressBar } from '../ui/ProgressBar';
import { Collapsible, Section } from '../ui/Section';
import { Sheet } from '../ui/Sheet';

const styles = StyleSheet.create({
	card: { ...card, gap: spacing.sm },
	name: typography.label,
	warning: { color: colors.amber },
});

export const OfflineSheet = ({ visible, activeBasemap, onClose, onPickArea, onShowArea, onSwitchMap }) => {
	const { formatDate, t, tRaw } = useI18n();
	const whyOffline = tRaw('mobile:basemap.whyOffline') ?? [];
	const dialog = useDialog();
	const { areas, savedAt, resume, pause, remove, reload } = useOfflineAreas();
	const download = useOfflineDownload();
	const usage = useCacheUsage(visible, areas);

	useEffect(() => {
		if (visible) reload().catch(err => console.error('Failed to read the offline areas:', err));
	}, [visible, reload]);

	const sizeOf = bytes => t('mobile:offlineAreas.size', { size: toMegabytes(bytes) });
	const dateOf = time => formatDate(new Date(time));
	const bytesOf = area => download?.id === area.id ? download.bytes : area.bytes;
	const areaBytes = areas.reduce((sum, area) => sum + bytesOf(area), 0);

	const confirmRemove = async area => {
		const confirmed = await dialog.confirm({ title: t('mobile:offlineAreas.deleteTitle'), message: t('mobile:offlineAreas.deleteMessage', { name: area.name }), confirmLabel: t('mobile:offlineAreas.delete') });
		if (confirmed) await remove(area.id);
	};

	const renderArea = area => {
		const active = download?.id === area.id;
		const percent = active ? download.percent : area.percent;
		const overLimit = !area.complete && !active && reachesSizeLimit(area.bytes);
		const state = area.complete
			? t(`mobile:offlineAreas.detail.${detailLevel(area.maxZoom)}`)
			: t(active ? 'mobile:offlineAreas.downloading' : 'mobile:offlineAreas.incomplete', { percent: Math.floor(percent) });

		return (
			<View key={area.id} style={styles.card}>
				<Text style={styles.name}>{area.name}</Text>
				<Hint>{`${sizeOf(bytesOf(area))} · ${state} · ${dateOf(area.createdAt)}`}</Hint>
				{!area.complete && <ProgressBar percent={percent} />}
				{active && download.stalled && <Hint style={styles.warning}>{t('mobile:offlineAreas.waiting')}</Hint>}
				{overLimit && <ErrorText>{t('mobile:offlineAreas.overLimit', { limit: toMegabytes(OFFLINE_DOWNLOAD.maxBytes) })}</ErrorText>}
				{active && <Button variant="secondary" label={t('mobile:offlineAreas.pause')} onPress={pause} />}
				{!area.complete && !active && !overLimit && <Button label={t('mobile:offlineAreas.resume')} disabled={Boolean(download)} onPress={() => resume(area)} />}
				<ActionRow>
					<Button grow variant="secondary" label={t('mobile:offlineAreas.show')} onPress={() => onShowArea(area.bounds)} />
					<Button grow variant="ghost" label={t('mobile:offlineAreas.delete')} disabled={Boolean(download) && !download.id} onPress={() => confirmRemove(area)} />
				</ActionRow>
			</View>
		);
	};

	const footer = canDownloadAreas ? (
		<>
			<Button icon="download" label={t('mobile:offlineAreas.newArea')} disabled={Boolean(download)} onPress={onPickArea} />
			{download && <Hint>{t('mobile:offlineAreas.busy')}</Hint>}
		</>
	) : <Hint>{t('mobile:offlineAreas.unsupported')}</Hint>;

	return (
		<Sheet visible={visible} title={t('mobile:offlineAreas.title')} onClose={onClose} footer={footer}>
			<Hint>{t('mobile:offlineAreas.intro')}</Hint>
			{areas.length > 0 && activeBasemap !== OPENFREEMAP_NAME && (
				<View style={styles.card}>
					<Hint style={styles.warning}>{t('mobile:offlineAreas.otherMap', { map: activeBasemap })}</Hint>
					<Button variant="secondary" label={t('mobile:offlineAreas.switchMap')} onPress={onSwitchMap} />
				</View>
			)}
			<Section title={t('mobile:offlineAreas.saved')}>
				{areas.length === 0 && !download && <Hint>{t('mobile:offlineAreas.empty')}</Hint>}
				{download && !download.id && <Hint>{t('mobile:offlineAreas.preparing')}</Hint>}
				{areas.map(renderArea)}
				{areas.length > 0 && savedAt && <Hint>{t('mobile:offlineAreas.dataDate', { date: dateOf(savedAt) })}</Hint>}
			</Section>

			<View>
				<Collapsible title={t('mobile:offlineAreas.storage')} summary={sizeOf(areaBytes + (usage?.browsed ?? 0))}>
					<View style={styles.card}>
						<ValueRow label={t('mobile:offlineAreas.areasStorage')} value={sizeOf(areaBytes)} />
						{usage && (
							<>
								<ValueRow label={t('mobile:offlineAreas.browsed')} value={t('mobile:offlineAreas.browsedOf', { size: toMegabytes(usage.browsed), limit: Math.round(AMBIENT_CACHE_BYTES / 1_000_000) })} />
								<ProgressBar percent={usage.browsed / AMBIENT_CACHE_BYTES * 100} />
							</>
						)}
					</View>
					<Hint>{t('mobile:offlineAreas.autoHint')}</Hint>
				</Collapsible>
				<Collapsible title={t('mobile:basemap.whyOfflineTitle')}>
					<View style={styles.card}>
						{whyOffline.map(paragraph => <Hint key={paragraph}>{paragraph}</Hint>)}
					</View>
				</Collapsible>
			</View>
		</Sheet>
	);
};
