import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { collectFilteredNodes } from '@meshcore-map/core/nodes';
import { NODES_CHECK_INTERVAL_MS, NODES_LINK_MAX_AGE_MS } from '@meshcore-map/core/nodes-refresh';
import { createNodesSync, isSyncing } from '@meshcore-map/core/nodes-sync';
import { loadRadioFilters } from '@meshcore-map/core/radio-filter-utils';
import { API_BASE } from '../config';
import { downloadRegion, readCachedRegion } from '../data/nodesRepository';
import { useSettings } from './SettingsContext';
import { useOnResume } from './useOnResume';

const NodesContext = createContext(null);
const NodesStatusContext = createContext(null);

const createSync = () => createNodesSync({ readCached: readCachedRegion, download: (region, options) => downloadRegion(API_BASE, region, options) });

// The nodes on the map and their synchronization (packages/core/src/nodes-sync.js).
// The data and the status live in separate contexts: the download progress ticks many times, and only its indicators have to follow it.
export const NodesProvider = ({ children }) => {
	const { settings } = useSettings();
	const { region, onboardingDone } = settings;
	const [sync] = useState(createSync);
	const data = useSyncExternalStore(sync.subscribe, sync.getData);
	const status = useSyncExternalStore(sync.subscribe, sync.getStatus);
	// Filters that came with a link: they apply until the user returns to or changes their own, and are never saved.
	const [linkFilters, setLinkFilters] = useState(null);

	useEffect(() => sync.stop, [sync]);

	// Automatic node downloads start after onboarding. During onboarding the user starts the download.
	useEffect(() => {
		if (onboardingDone) void sync.sync(region);
	}, [sync, region, onboardingDone]);

	// The age of the copy is looked at while the app is open and again on return, since it can stay in the background for days.
	const check = useCallback(() => {
		if (onboardingDone && AppState.currentState === 'active') void sync.sync(region, { auto: true });
	}, [sync, region, onboardingDone]);

	useEffect(() => {
		const timer = setInterval(check, NODES_CHECK_INTERVAL_MS);

		return () => clearInterval(timer);
	}, [check]);

	useOnResume(check);

	// A refresh the user asked for.
	const refresh = useCallback(() => sync.sync(region, { force: true, manual: true }), [sync, region]);

	// For a link to a node the saved copy lacks: downloads a newer one if there can be one. Returns whether a download started.
	const refreshForLink = useCallback(() => {
		const shown = sync.getData();
		if (shown.region !== region || Date.now() - shown.fetchedAt < NODES_LINK_MAX_AGE_MS) return false;

		void sync.sync(region, { force: true });
		return true;
	}, [sync, region]);

	// The clustering zoom is left out on purpose: changing it must not rebuild the whole node list.
	const filters = useMemo(() => linkFilters ? { ...linkFilters, radioFilters: loadRadioFilters(linkFilters) } : settings.filters, [linkFilters, settings.filters]);
	const { nodeFilter, radioFilters, fromDate, fromInsertDate } = filters;
	const filtered = useMemo(() => collectFilteredNodes({ nodeFilter, radioFilters, fromDate, fromInsertDate }, data.byType), [nodeFilter, radioFilters, fromDate, fromInsertDate, data.byType]);

	// The nodes of the current region are as complete as they get for now.
	const settled = !isSyncing(status) && (data.region === region || status.phase === 'failed');
	const value = useMemo(() => ({ ...data, filters, filtered, linkFilters: linkFilters !== null, setLinkFilters, settled, sync, refresh, refreshForLink }), [data, filters, filtered, linkFilters, settled, sync, refresh, refreshForLink]);

	return (
		<NodesContext.Provider value={value}>
			<NodesStatusContext.Provider value={status}>{children}</NodesStatusContext.Provider>
		</NodesContext.Provider>
	);
};

export const useNodes = () => useContext(NodesContext);

export const useNodesStatus = () => useContext(NodesStatusContext);
