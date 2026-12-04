import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collectFilteredNodes } from '@meshcore-map/core/nodes';
import { needsNodesRefresh, NODES_LINK_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { loadRadioFilters } from '@meshcore-map/core/radio-filter-utils';
import { API_BASE } from '../config';
import { downloadRegion, readCachedRegion } from '../data/nodesRepository';
import { haptics } from '../ui/haptics';
import { useSettings } from './SettingsContext';
import { useOnResume } from './useOnResume';

const NodesContext = createContext(null);
const NodesStatusContext = createContext(null);

const EMPTY = { nodes: [], byType: {}, radioOptions: {}, fetchedAt: null };

// Phases: 'idle' | 'loading' (reading the cache) | 'downloading' | 'ready' | 'error'.
// The data and the status live in separate contexts: the download progress ticks many times, and only the status banner has to follow them.
export const NodesProvider = ({ children }) => {
	const { settings, ready } = useSettings();
	const { region } = settings;
	const [data, setData] = useState(EMPTY);
	const [phase, setPhase] = useState('idle');
	const [progress, setProgress] = useState(0);
	const [error, setError] = useState(null);
	// The region whose load has finished (successfully or not), null while one runs.
	const [settledRegion, setSettledRegion] = useState(null);
	// Filters that came with a link: they apply until the user returns to or changes their own, and are never saved.
	const [linkFilters, setLinkFilters] = useState(null);
	// The running load, null when there is none.
	const loadRef = useRef(null);
	// Which region's copy is in `data`, and from when. A copy already in memory is not read and decoded again.
	const shownRef = useRef(null);
	// When the last download of each region failed, until one succeeds.
	const failedRef = useRef({});

	const show = useCallback((shownRegion, next) => {
		shownRef.current = { region: shownRegion, fetchedAt: next.fetchedAt, count: next.nodes.length };
		setData(next);
		setPhase('ready');
	}, []);

	// force: download whatever the age of the saved copy; quiet: without the haptics that answer a tap.
	const refresh = useCallback(async ({ force = false, quiet = false } = {}) => {
		if (!region) return;

		loadRef.current?.abort();
		const controller = new AbortController();
		loadRef.current = controller;
		const { signal } = controller;
		const copyInMemory = () => (shownRef.current?.region === region ? shownRef.current : null);

		setError(null);
		setSettledRegion(null);
		try {
			if (!copyInMemory()) {
				setPhase('loading');
				const cached = await readCachedRegion(region);
				if (signal.aborted) return;
				// Without a cached copy the previous region's nodes stay on the map until the download finishes (or fails), instead of flashing an empty map.
				if (cached) show(region, cached);
			}

			const copy = copyInMemory();
			if (copy && !force && !needsNodesRefresh({ region, fetchedAt: copy.fetchedAt, failedAt: failedRef.current[region] })) {
				setPhase('ready');
				return;
			}

			setPhase(copy ? 'ready' : 'downloading');
			setProgress(0);
			const downloaded = await downloadRegion(API_BASE, region, {
				signal,
				// A refresh the user asked for takes whatever the server has.
				savedCount: force && !quiet ? 0 : copy?.count,
				// Only a first download shows its progress; a refresh runs behind the saved copy.
				// Whole percents only: identical values bail out of the state update, so a large download does not re-render once per chunk.
				onProgress: copy ? undefined : fraction => setProgress(Math.round(fraction * 100)),
			});
			if (signal.aborted) return;
			delete failedRef.current[region];
			show(region, downloaded);
			if (force && !quiet) haptics.success();
		} catch (err) {
			if (signal.aborted) return;
			console.error('Failed to load nodes:', err);
			failedRef.current[region] = Date.now();
			if (force && !quiet) haptics.error();
			setError(err);
			if (copyInMemory()) {
				setPhase('ready');
			} else {
				shownRef.current = null;
				setData(EMPTY);
				setPhase('error');
			}
		} finally {
			if (loadRef.current === controller) {
				loadRef.current = null;
				setSettledRegion(region);
			}
		}
	}, [region, show]);

	// For a link to a node the saved copy lacks: downloads a newer one if there can be one. Returns whether a download started.
	const refreshForLink = useCallback(() => {
		const copy = shownRef.current;
		if (copy?.region !== region || Date.now() - copy.fetchedAt < NODES_LINK_MAX_AGE_MS) return false;

		void refresh({ force: true, quiet: true });
		return true;
	}, [region, refresh]);

	const cancel = useCallback(() => {
		loadRef.current?.abort();
		loadRef.current = null;
		setProgress(0);
		setError(Object.assign(new Error('Download canceled'), { canceled: true }));
		setPhase('error');
		setSettledRegion(region);
	}, [region]);

	useEffect(() => {
		if (!ready) return undefined;

		void refresh();
		return () => loadRef.current?.abort();
	}, [ready, refresh]);

	// The app can stay in the background for days, so the age of the data is checked again on return. A load already running is left alone.
	useOnResume(() => {
		if (ready && !loadRef.current) void refresh();
	});

	// The clustering zoom is left out on purpose: changing it must not rebuild the whole node list.
	const filters = useMemo(() => linkFilters ? { ...linkFilters, radioFilters: loadRadioFilters(linkFilters) } : settings.filters, [linkFilters, settings.filters]);
	const { nodeFilter, radioFilters, fromDate, fromInsertDate } = filters;
	const filtered = useMemo(() => collectFilteredNodes({ nodeFilter, radioFilters, fromDate, fromInsertDate }, data.byType), [nodeFilter, radioFilters, fromDate, fromInsertDate, data.byType]);

	const settled = settledRegion === region;
	const value = useMemo(() => ({ ...data, filters, filtered, linkFilters: linkFilters !== null, setLinkFilters, settled, refresh, refreshForLink, cancel }), [data, filters, filtered, linkFilters, settled, refresh, refreshForLink, cancel]);
	const status = useMemo(() => ({ phase, progress, error }), [phase, progress, error]);

	return (
		<NodesContext.Provider value={value}>
			<NodesStatusContext.Provider value={status}>{children}</NodesStatusContext.Provider>
		</NodesContext.Provider>
	);
};

export const useNodes = () => useContext(NodesContext);

export const useNodesStatus = () => useContext(NodesStatusContext);
