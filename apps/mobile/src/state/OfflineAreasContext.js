import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { nearsSizeLimit, pinStyle, reachesSizeLimit } from '@meshcore-map/core/offline-areas';
import { areaStatus, createArea, deleteArea, dropPin, followCurrentTiles, limitRequests, listAreas, pauseArea, readPin, resumeArea } from '../data/offlineAreas';
import { useI18n } from '../i18n';
import { useToast } from '../ui/Toast';
import { useOnResume } from './useOnResume';

const POLL_MS = 1000;
const FAST_POLL_MS = 200;

const OfflineAreasContext = createContext(null);
const OfflineDownloadContext = createContext(null);

const refreshTileVersion = pin => followCurrentTiles(pin).catch(err => console.warn('Current tile version unknown:', err.message));

// It lives above the screen, so closing the panel does not stop a download.
// The progress has its own context: it ticks every second, and only the offline panel has to follow it.
export const OfflineAreasProvider = ({ children }) => {
	const { t } = useI18n();
	const showToast = useToast();
	const [areas, setAreas] = useState([]);
	// undefined while it is being read, null without saved areas.
	const [pin, setPin] = useState(undefined);
	// The running download: { id, name, bounds, percent, bytes, stalled }. id is null while it is being prepared.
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

	// The pin lives only as long as some area uses it. A download still being prepared already holds it, though its area is not listed yet.
	const dropUnusedPin = useCallback(async () => {
		if ((await reload()).length > 0 || busy.current) return;

		dropPin();
		setPin(null);
	}, [reload]);

	const finish = useCallback(async () => {
		busy.current = false;
		setDownload(null);
		await limitRequests(false);
		await dropUnusedPin();
	}, [dropUnusedPin]);

	const report = useCallback((message, err) => {
		console.error(message, err);
		showToast(message, { status: 'error', group: 'offline-areas' });
	}, [showToast]);

	const markStalled = useCallback(message => {
		console.warn('Offline download request failed:', message);
		setDownload(current => current && { ...current, stalled: true });
	}, []);

	useEffect(() => {
		if (!activeId) return undefined;

		let stopped = false;
		let left = false;
		let timer;
		let bytes = 0;
		const poll = async () => {
			const status = await areaStatus(activeId);
			if (stopped || !status) return;

			bytes = status.completedResourceSize;

			if (status.state === 'complete') {
				stopped = true;
				showToast(t('offlineAreas:done'), { group: 'offline-areas' });
				// Refresh the area list before clearing the active download so the UI can show the completed area immediately.
				await reload().catch(err => console.warn('Saved areas not read:', err.message));
				await finish();
			} else if (reachesSizeLimit(status.completedResourceSize)) {
				stopped = true;
				// A download that could not be paused goes on, so the next poll tries again.
				await pauseArea(activeId).catch(err => {
					stopped = false;
					throw err;
				});
				report(t('offlineAreas:tooLargeStopped'));
				await finish();
			} else {
				setDownload(current => {
					// The same object when nothing moved, so a waiting download does not re-render its followers every second.
					if (!current || (current.percent === status.percentage && current.bytes === status.completedResourceSize)) return current;

					return { ...current, percent: status.percentage, bytes: status.completedResourceSize, stalled: current.stalled && status.completedResourceSize === current.bytes };
				});
			}
		};

		const schedule = () => {
			timer = setTimeout(async () => {
				await poll().catch(err => console.warn('Offline download status unavailable:', err.message));
				if (!left) schedule();
			}, nearsSizeLimit(bytes) ? FAST_POLL_MS : POLL_MS);
		};
		schedule();

		return () => {
			stopped = true;
			left = true;
			clearTimeout(timer);
		};
	}, [activeId, finish, reload, report, showToast, t]);

	// The size limit is checked from JS, which sleeps in the background, so a download is paused on leaving the app and resumed on coming back.
	// The ref holds a promise of the id paused that way, of null when pausing failed.
	const suspended = useRef(null);
	const suspend = useCallback(id => {
		suspended.current = pauseArea(id).then(finish).then(() => id).catch(err => {
			console.warn('Download not paused in the background:', err.message);

			return null;
		});
	}, [finish]);

	// One download at a time: the provider's limits are per download, and so is the limit on parallel requests. begin() resolves to the pack id.
	const run = useCallback(async ({ name, bounds }, begin) => {
		if (busy.current) return;

		busy.current = true;
		setDownload({ id: null, name, bounds, percent: 0, bytes: 0, stalled: false });
		try {
			const id = await begin();
			setDownload(current => current && { ...current, id });
			await reload();
			if (AppState.currentState === 'background') suspend(id);
		} catch (err) {
			report(t('offlineAreas:failed'), err);
			await finish().catch(error => console.error('Failed to clean up after the download:', error));
		}
	}, [reload, finish, report, suspend, t]);

	const start = useCallback(area => run(area, async () => {
		const { id, pin: used } = await createArea(area, markStalled);
		setPin(used);

		return id;
	}), [run, markStalled]);

	const resume = useCallback(area => run(area, async () => {
		await resumeArea(area.id, markStalled);

		return area.id;
	}), [run, markStalled]);

	useEffect(() => {
		const subscription = AppState.addEventListener('change', state => {
			if (state === 'background' && activeId) {
				suspend(activeId);
			} else if (state === 'active' && suspended.current) {
				const pending = suspended.current;
				suspended.current = null;
				pending.then(async id => {
					const area = id && (await reload()).find(item => item.id === id);
					if (area && AppState.currentState === 'active') await resume(area);
				}).catch(err => console.warn('Download not resumed:', err.message));
			}
		});

		return () => subscription.remove();
	}, [activeId, suspend, resume, reload]);

	const pause = useCallback(async () => {
		if (!activeId) return;

		try {
			await pauseArea(activeId);
			await finish();
		} catch (err) {
			report(t('offlineAreas:pauseFailed'), err);
		}
	}, [activeId, finish, report, t]);

	const remove = useCallback(async id => {
		try {
			await deleteArea(id);
			await (id === activeId ? finish() : dropUnusedPin());
		} catch (err) {
			report(t('offlineAreas:deleteFailed'), err);
		}
	}, [activeId, finish, dropUnusedPin, report, t]);

	// The style of a map that draws the saved areas: the one saved with them, or the one bundled with the app. null without saved areas.
	const styleFor = useCallback(({ style }) => (pin ? pinStyle(typeof style === 'string' ? pin.style : style, pin.tileJson) : null), [pin]);

	const value = useMemo(() => ({ areas, loaded: pin !== undefined, styleFor, savedAt: pin?.createdAt ?? null, start, resume, pause, remove, reload }), [areas, pin, styleFor, start, resume, pause, remove, reload]);

	return (
		<OfflineAreasContext.Provider value={value}>
			<OfflineDownloadContext.Provider value={download}>{children}</OfflineDownloadContext.Provider>
		</OfflineAreasContext.Provider>
	);
};

export const useOfflineAreas = () => useContext(OfflineAreasContext);

export const useOfflineDownload = () => useContext(OfflineDownloadContext);
