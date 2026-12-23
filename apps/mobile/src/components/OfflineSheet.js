import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OPENFREEMAP_NAME } from '@meshcore-map/core/basemaps';
import { toMegabytes } from '@meshcore-map/core/map-cache';
import { detailLevel, OFFLINE_DOWNLOAD, reachesSizeLimit } from '@meshcore-map/core/offline-areas';
import { Button } from '@mobile/ui/Button';
import { AMBIENT_CACHE_BYTES } from '../data/mapOffline';
import { canDownloadAreas } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { useOfflineAreas, useOfflineDownload } from '../state/OfflineAreasContext';
import { useCacheUsage } from '../state/useCacheUsage';
import { card, colors, spacing, typography } from '../theme';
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

export const OfflineSheet = ({ activeBasemap, onClose, onPickArea, onShowArea, onSwitchMap }) => {
	const { formatDate, t, tRaw } = useI18n();
	const whyOffline = tRaw('mobile:basemap.whyOffline') ?? [];
	const dialog = useDialog();
	const { areas, savedAt, resume, pause, remove, reload } = useOfflineAreas();
	const download = useOfflineDownload();
	const usage = useCacheUsage(areas);

	useEffect(() => {
		reload().catch(err => console.error('Failed to read the offline areas:', err));
	}, [reload]);

	const sizeOf = bytes => t('offlineAreas:size', { size: toMegabytes(bytes) });
	const dateOf = time => formatDate(new Date(time));
	const bytesOf = area => download?.id === area.id ? download.bytes : area.bytes;
	const areaBytes = areas.reduce((sum, area) => sum + bytesOf(area), 0);

	const confirmRemove = async area => {
		const confirmed = await dialog.confirm({ title: t('offlineAreas:deleteTitle'), message: t('offlineAreas:deleteMessage', { name: area.name }), confirmLabel: t('offlineAreas:delete') });
		if (confirmed) await remove(area.id);
	};

	const renderArea = area => {
		const active = download?.id === area.id;
		const percent = active ? download.percent : area.percent;
		const overLimit = !area.complete && !active && reachesSizeLimit(area.bytes);
		const state = area.complete
			? t(`offlineAreas:detail.${detailLevel(area.maxZoom)}`)
			: t(active ? 'offlineAreas:downloading' : 'offlineAreas:incomplete', { percent: Math.floor(percent) });

		return (
			<View key={area.id} style={styles.card}>
				<Text style={styles.name}>{area.name}</Text>
				<Hint>{`${sizeOf(bytesOf(area))} · ${state} · ${dateOf(area.createdAt)}`}</Hint>
				{!area.complete && <ProgressBar percent={percent} />}
				{active && download.stalled && <Hint style={styles.warning}>{t('offlineAreas:waiting')}</Hint>}
				{overLimit && <ErrorText>{t('offlineAreas:overLimit', { limit: toMegabytes(OFFLINE_DOWNLOAD.maxBytes) })}</ErrorText>}
				{active && <Button variant="secondary" label={t('offlineAreas:pause')} onPress={pause} />}
				{!area.complete && !active && !overLimit && <Button label={t('offlineAreas:resume')} disabled={Boolean(download)} onPress={() => resume(area)} />}
				<ActionRow>
					<Button grow variant="secondary" label={t('offlineAreas:show')} onPress={() => onShowArea(area.bounds)} />
					<Button grow variant="ghost" label={t('offlineAreas:delete')} disabled={Boolean(download) && !download.id} onPress={() => confirmRemove(area)} />
				</ActionRow>
			</View>
		);
	};

	const footer = canDownloadAreas ? (
		<>
			<Button icon="download" label={t('offlineAreas:newArea')} disabled={Boolean(download)} onPress={onPickArea} />
			{download && <Hint>{t('offlineAreas:busy')}</Hint>}
		</>
	) : <Hint>{t('offlineAreas:unsupported')}</Hint>;

	return (
		<Sheet memoryKey="offline" title={t('offlineAreas:title')} onClose={onClose} footer={footer}>
			<Hint>{t('offlineAreas:intro')}</Hint>
			{areas.length > 0 && activeBasemap !== OPENFREEMAP_NAME && (
				<View style={styles.card}>
					<Hint style={styles.warning}>{t('offlineAreas:otherMap', { map: activeBasemap })}</Hint>
					<Button variant="secondary" label={t('offlineAreas:switchMap')} onPress={onSwitchMap} />
				</View>
			)}
			<Section title={t('offlineAreas:saved')}>
				{areas.length === 0 && !download && <Hint>{t('offlineAreas:empty')}</Hint>}
				{download && !download.id && <Hint>{t('offlineAreas:preparing')}</Hint>}
				{areas.map(renderArea)}
				{areas.length > 0 && savedAt && <Hint>{t('offlineAreas:dataDate', { date: dateOf(savedAt) })}</Hint>}
			</Section>

			<View>
				<Collapsible id="offline.storage" title={t('offlineAreas:storage')} summary={sizeOf(areaBytes + (usage?.browsed ?? 0))}>
					<View style={styles.card}>
						<ValueRow label={t('offlineAreas:areasStorage')} value={sizeOf(areaBytes)} />
						{usage && (
							<>
								<ValueRow label={t('offlineAreas:browsed')} value={t('offlineAreas:browsedOf', { size: toMegabytes(usage.browsed), limit: Math.round(AMBIENT_CACHE_BYTES / 1_000_000) })} />
								<ProgressBar percent={usage.browsed / AMBIENT_CACHE_BYTES * 100} />
							</>
						)}
					</View>
					<Hint>{t('offlineAreas:autoHint')}</Hint>
				</Collapsible>
				<Collapsible id="offline.why" title={t('mobile:basemap.whyOfflineTitle')}>
					<View style={styles.card}>
						{whyOffline.map(paragraph => <Hint key={paragraph}>{paragraph}</Hint>)}
					</View>
				</Collapsible>
			</View>
		</Sheet>
	);
};
