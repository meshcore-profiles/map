import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { OFFLINE_DOWNLOAD, pinStyle } from '@meshcore-map/core/offline-areas';
import { areaStatus, createArea, deleteArea, dropPin, followCurrentTiles, limitRequests, listAreas, pauseArea, readPin, resumeArea } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { haptics } from '../ui/haptics';
import { useToast } from '../ui/Toast';
import { useOnResume } from './useOnResume';

const POLL_MS = 1000;

const OfflineAreasContext = createContext(null);

const refreshTileVersion = pin => followCurrentTiles(pin).catch(err => console.warn('Current tile version unknown:', err.message));

// The saved areas and the one download that can run. It lives above the screen, so closing the panel does not stop a download.
export const OfflineAreasProvider = ({ children }) => {
	const { t } = useI18n();
	const showToast = useToast();
	const [areas, setAreas] = useState([]);
	// undefined while it is being read, null without saved areas.
	const [pin, setPin] = useState(undefined);
	// The running download: { id, percent, bytes, stalled }. id is null while it is being prepared.
	const [download, setDownload] = useState(null);
	const busy = useRef(false);
	const activeId = download?.id ?? null;

	const reload = useCallback(async () => {
		const list = await listAreas();
		setAreas(list);

		return list;
	}, []);

	useEffect(() => {
		const load = async () => {
			const [saved, list] = await Promise.all([readPin(), reload()]);
			if (saved && list.length === 0) dropPin();

			const current = list.length > 0 ? saved : null;
			setPin(current);
			await refreshTileVersion(current);
		};

		load().catch(err => {
			console.error('Failed to read the offline areas:', err);
			setPin(current => current ?? null);
		});
	}, [reload]);

	useOnResume(() => {
		if (pin) void refreshTileVersion(pin);
	});

	const finish = useCallback(async () => {
		busy.current = false;
		setDownload(null);
		await limitRequests(false);
		await reload();
	}, [reload]);

	const report = useCallback((message, err) => {
		console.error(message, err);
		haptics.error();
		showToast(message, { status: 'error', group: 'offline-areas' });
	}, [showToast]);

	const markStalled = useCallback(message => {
		console.warn('Offline download request failed:', message);
		setDownload(current => current && { ...current, stalled: true });
	}, []);

	useEffect(() => {
		if (!activeId) return undefined;

		let stopped = false;
		const poll = async () => {
			const status = await areaStatus(activeId);
			if (stopped || !status) return;

			if (status.state === 'complete') {
				stopped = true;
				haptics.success();
				showToast(t('mobile:offlineAreas.done'), { group: 'offline-areas' });
				await finish();
			} else if (status.completedResourceSize > OFFLINE_DOWNLOAD.maxBytes) {
				stopped = true;
				await pauseArea(activeId);
				report(t('mobile:offlineAreas.tooLargeStopped'));
				await finish();
			} else {
				setDownload(current => current && {
					...current,
					percent: status.percentage,
					bytes: status.completedResourceSize,
					stalled: current.stalled && status.completedResourceSize === current.bytes,
				});
			}
		};

		const timer = setInterval(() => poll().catch(err => console.warn('Offline download status unavailable:', err.message)), POLL_MS);

		return () => {
			stopped = true;
			clearInterval(timer);
		};
	}, [activeId, finish, report, showToast, t]);

	// One download at a time: the provider's limits are per download, and so is the limit on parallel requests. begin() resolves to the pack id.
	const run = useCallback(async begin => {
		if (busy.current) return;

		busy.current = true;
		setDownload({ id: null, percent: 0, bytes: 0, stalled: false });
		try {
			const id = await begin();
			setDownload(current => current && { ...current, id });
			await reload();
		} catch (err) {
			report(t('mobile:offlineAreas.failed'), err);
			await finish().catch(error => console.error('Failed to clean up after the download:', error));
		}
	}, [reload, finish, report, t]);

	const start = useCallback(area => run(async () => {
		const { id, pin: used } = await createArea(area, markStalled);
		setPin(used);

		return id;
	}), [run, markStalled]);

	const resume = useCallback(id => run(async () => {
		await resumeArea(id, markStalled);

		return id;
	}), [run, markStalled]);

	const pause = useCallback(async () => {
		if (!activeId) return;

		try {
			await pauseArea(activeId);
			await finish();
		} catch (err) {
			report(t('mobile:offlineAreas.failed'), err);
		}
	}, [activeId, finish, report, t]);

	const remove = useCallback(async id => {
		try {
			await deleteArea(id);
			if (id === activeId) await finish();

			if ((await reload()).length === 0) {
				dropPin();
				setPin(null);
			}
		} catch (err) {
			report(t('mobile:offlineAreas.deleteFailed'), err);
		}
	}, [activeId, finish, reload, report, t]);

	// The OpenFreeMap style the saved areas are drawn with; null without any.
	const style = useMemo(() => (pin ? pinStyle(pin.style, pin.tileJson) : null), [pin]);

	const value = useMemo(() => ({ areas, loaded: pin !== undefined, style, savedAt: pin?.createdAt ?? null, download, start, resume, pause, remove, reload }), [areas, pin, style, download, start, resume, pause, remove, reload]);

	return <OfflineAreasContext.Provider value={value}>{children}</OfflineAreasContext.Provider>;
};

export const useOfflineAreas = () => useContext(OfflineAreasContext);
