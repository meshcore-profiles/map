import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { basemapFailureKey, basemapRetryDelay, drawsSavedAreas, ESRI_HYBRID_NAME, failuresByName, FORBIDDEN_STATUS, isPublicKeyFailure, mergeApiKeys, OPENFREEMAP_NAME, resolveBasemap, withBasemapFailure, withoutBasemapFailure } from '@meshcore-map/core/basemaps';
import { localizeMapStyle } from '@meshcore-map/core/map-language';
import { isTileJson } from '@meshcore-map/core/offline-areas';
import { isRefusal, loadWithSavedCopy } from '@meshcore-map/core/saved-fallback';
import { SITES, toMaplibreZoomLimits } from '@meshcore-map/core/sites';
import { ESRI_POWERED_BY, esriSourceCredits, tidyEsriStyle, toUnstoredStyle } from '@meshcore-map/core/vector-styles';
import { createBasemaps, GLYPHS_URL, needsRequest } from '../data/basemaps';
import { mapPrefetches } from '../data/mapOffline';
import { fetchMapDocument } from '../data/basemapStyle';
import { useI18n } from '../i18n';
import { useOfflineAreas } from '../state/OfflineAreasContext';
import { useOnResume } from '../state/useOnResume';
import { readJson, writeJson } from '../storage/files';
import { useToast } from '../ui/Toast';

const SAVED_STYLE_GRACE_MS = 2000;
const RECOVERY_CHECK_MS = 15000;

const styleFile = name => `basemap-style-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;

// Vector styles are fetched here, not by the native map: a rejected key (403) is then known before the map is mounted, instead of an empty map
// sitting there until the native side reports the failure and the busy JS thread gets to react.
// The last style that loaded is kept so the app can start offline or on a poor connection (the tiles come from the native map cache). When it stands in
// for the answer: packages/core/src/saved-fallback.js.
const fetchStyle = async (url, options) => {
	const style = await fetchMapDocument(url, options);
	if (!Array.isArray(style?.layers) || !style.sources) throw new Error('Invalid map style');

	return style;
};

const loadUnstoredStyle = async ({ provider, url }) => {
	const style = await fetchStyle(url, { noStore: true });

	return toUnstoredStyle(provider === 'esri' ? tidyEsriStyle(style) : style, { glyphs: provider === 'maptiler' ? null : GLYPHS_URL, loadDocument: source => fetchMapDocument(source, { noStore: true }) });
};

// The native map says nothing when it cannot read a source, so a bundled style is used only after its TileJSON has answered here.
const fetchStoredStyle = async ({ url, style, tileJson }) => {
	if (!tileJson) return fetchStyle(url);
	if (!isTileJson(await fetchMapDocument(tileJson))) throw new Error('Invalid map source');

	return style;
};

// A copy is saved with its address, which changes with the key, the region and, for some maps, the language. Earlier versions saved the bare style.
// Of a bundled style only the address is saved: it means that the native cache has the TileJSON, which the light OpenFreeMap leaves there as well.
const readSavedStyle = async ({ name, url, style, tileJson }) => {
	const saved = await readJson(styleFile(name));
	if (tileJson) return saved?.url === tileJson || await readJson(styleFile(OPENFREEMAP_NAME)) ? { value: style, current: true } : null;
	if (!saved) return null;

	return saved.style ? { value: saved.style, current: saved.url === url } : { value: saved, current: false };
};

const saveStyle = ({ name, url, tileJson }, style) => writeJson(styleFile(name), tileJson ? { url: tileJson } : { url, style })
	.catch(err => console.warn('Basemap style not saved:', err.message));

// Asks the provider itself, since a saved copy says nothing about whether a failed map works again.
const fetchAnew = async basemap => {
	if (basemap.onlineOnly) return loadUnstoredStyle(basemap);

	const style = await fetchStoredStyle(basemap);
	void saveStyle(basemap, style);

	return style;
};

const loadStoredStyle = (basemap, onLateRefusal) => loadWithSavedCopy({
	load: () => fetchStoredStyle(basemap),
	readSaved: () => readSavedStyle(basemap),
	save: style => saveStyle(basemap, style),
	graceMs: SAVED_STYLE_GRACE_MS,
	onLateRefusal,
});

// enabled: false holds back fetching a style while no map is shown.
export const useBasemap = ({ config, settings, update, enabled = true }) => {
	const { t, tRaw } = useI18n();
	const showToast = useToast();

	const attributions = useMemo(() => tRaw('basemap:attribution') ?? {}, [tRaw]);
	const language = settings.mapLanguage ?? SITES[settings.region].mapLanguage;
	const basemaps = useMemo(() => createBasemaps({ ...mergeApiKeys(config?.basemaps, settings.apiKeys), placeUnknown: !config || Boolean(config.isFallback) }, settings.region, language, attributions, mapPrefetches), [config, settings.apiKeys, settings.region, language, attributions]);
	// Addresses that failed to load in this session. The wanted map is replaced only for the session: saving the fallback would keep the app on it for good, even after the keys are fixed or the network is back.
	const [failureLog, setFailureLog] = useState({});
	// The native side can report one failing style several times, so a failure is recognized against the latest value, not the one of the last render.
	const failureLogRef = useRef(failureLog);
	// The retries of the failed addresses: { [url]: { count, at } }.
	const retries = useRef({});
	// The maps the user has already been told about. Switching the region may fail the same map at another address, which needs no second message.
	const announced = useRef(new Set());
	const saveFailureLog = useCallback(log => {
		failureLogRef.current = log;
		setFailureLog(log);
	}, []);
	const failures = useMemo(() => failuresByName(basemaps, failureLog), [basemaps, failureLog]);
	const [fetched, setFetched] = useState({});
	// Addresses refused only after their saved style was already in use: asking for such a map again has to fetch it again.
	const refused = useRef(new Set());
	const forgetRefused = useCallback(urls => {
		const stale = urls.filter(url => refused.current.delete(url));
		if (stale.length) setFetched(current => Object.fromEntries(Object.entries(current).filter(([url]) => !stale.includes(url))));
	}, []);

	// A new config or new keys change what can load, so earlier failures no longer apply.
	useEffect(() => {
		announced.current.clear();
		saveFailureLog({});
		forgetRefused([...refused.current]);
	}, [config, settings.apiKeys, saveFailureLog, forgetRefused]);

	// A map just chosen is saved only once it can be shown, as on the website; until then the choice lives here. undefined: nothing waits.
	const [choice, setChoice] = useState(undefined);
	const chosen = choice === undefined ? settings.basemap : choice;
	// A map a tool needs while it is open. It is shown instead of the user's own and never saved.
	const [preview, setPreview] = useState(null);
	const selected = preview ?? chosen;
	const { wanted, active, usingFallback, followsDefault } = useMemo(() => resolveBasemap({ catalog: basemaps, selected, failures }), [basemaps, selected, failures]);
	const own = useMemo(() => resolveBasemap({ catalog: basemaps, selected: chosen, failures }).active, [basemaps, chosen, failures]);
	const activeBasemap = basemaps.byName(active);
	// With saved areas OpenFreeMap is drawn from the tiles they were saved with, which needs no request.
	const offlineAreas = useOfflineAreas();
	const { styleFor } = offlineAreas;
	const savedStyle = useMemo(() => drawsSavedAreas(active) ? styleFor(activeBasemap) : null, [active, activeBasemap, styleFor]);
	const { forbidden } = activeBasemap;
	const url = !savedStyle && !forbidden && needsRequest(activeBasemap) ? activeBasemap.url : null;

	const failureText = useCallback((name, status) => t(basemapFailureKey(basemaps, name, status), { status }), [basemaps, t]);
	const describeFailure = useCallback(name => failures[name] ? failureText(name, failures[name].status) : null, [failures, failureText]);

	const fail = useCallback((name, status) => {
		const next = withBasemapFailure(failureLogRef.current, basemaps.byName(name).url, status);
		if (next === failureLogRef.current) return;

		saveFailureLog(next);
		const { url: address } = basemaps.byName(name);
		retries.current[address] = { count: retries.current[address]?.count ?? 0, at: Date.now() };
		if (announced.current.has(name)) return;

		announced.current.add(name);
		const reason = failureText(name, status);
		const { active: fallback } = resolveBasemap({ catalog: basemaps, selected, failures: failuresByName(basemaps, next) });
		if (status === FORBIDDEN_STATUS && fallback !== name) {
			showToast(t('basemap:forbidden', { count: 1, failed: name, fallback }), { status: 'info', group: 'basemap' });
			return;
		}

		const summary = fallback === name ? t('basemap:allFailed', { reason }) : t('basemap:fallback', { count: 1, failed: name, reason, fallback });
		const path = [t('settings:title'), t('mobile:settings.advanced'), t('settings:apiKeys.label')].join(' > ');
		const message = isPublicKeyFailure(basemaps, name, status) ? `${summary} ${t('basemap:ownKeyHint', { path })}` : summary;
		showToast(message, { status: 'error', group: 'basemap' });
	}, [basemaps, selected, saveFailureLog, failureText, showToast, t]);

	const retry = useCallback(name => {
		const retried = basemaps.byName(name)?.url;
		announced.current.delete(name);
		delete retries.current[retried];
		saveFailureLog(withoutBasemapFailure(failureLogRef.current, retried));
		forgetRefused([retried]);
	}, [basemaps, saveFailureLog, forgetRefused]);

	// null ends the preview. Asking for a map again retries it.
	const previewBasemap = useCallback(name => {
		if (name) retry(name);
		setPreview(name);
	}, [retry]);

	// Choosing a map also retries it if it failed earlier. null follows the default, so the user gets a new default if it ever changes.
	const selectBasemap = useCallback(name => {
		retry(name ?? basemaps.defaultName);
		// Following the default pins nothing, so it is saved at once.
		setChoice(name ?? undefined);
		if (name === null) update({ basemap: null });
	}, [basemaps, retry, update]);

	useEffect(() => {
		if (enabled && forbidden) fail(active, FORBIDDEN_STATUS);
	}, [enabled, forbidden, active, fail]);

	// The map fails like any other, though its saved style was shown in the meantime. By then the address may belong to no map any more.
	const refuseLate = useEffectEvent((name, address, status) => {
		if (basemaps.byName(name)?.url !== address) return;

		refused.current.add(address);
		fail(name, status);
	});

	useEffect(() => {
		if (!enabled || !offlineAreas.loaded || !url || fetched[url]) return undefined;

		let canceled = false;
		(activeBasemap.onlineOnly ? loadUnstoredStyle(activeBasemap) : loadStoredStyle(activeBasemap, err => refuseLate(active, url, err.status)))
			.then(style => !canceled && setFetched(current => ({ ...current, [url]: style })))
			.catch(err => {
				if (canceled) return;

				console.warn(`Basemap "${active}" unavailable:`, err.message);
				fail(active, err.status);
			});

		return () => {
			canceled = true;
		};
	}, [enabled, offlineAreas.loaded, url, fetched, active, activeBasemap, fail]);

	// Brings the wanted map back once it can be had again, e.g. after a launch without a connection. A vector style is fetched first, so the map shown in the
	// meantime is left only for one that answers. now: without waiting for the retry to be due.
	const recovering = useRef(false);
	const recover = async ({ now = false } = {}) => {
		const target = basemaps.byName(wanted);
		const failure = target && failureLogRef.current[target.url];
		if (!enabled || recovering.current || !failure || isRefusal(failure)) return;

		const { count, at } = retries.current[target.url] ?? { count: 0, at: 0 };
		if (!now && Date.now() - at < basemapRetryDelay(count)) return;

		retries.current[target.url] = { count: count + 1, at: Date.now() };
		recovering.current = true;
		try {
			const drawnFromAreas = drawsSavedAreas(wanted) && styleFor(target);
			const style = !drawnFromAreas && needsRequest(target) ? await fetchAnew(target) : null;
			// A new config or a choice of the user may have settled it meanwhile.
			if (!failureLogRef.current[target.url]) return;

			if (style) setFetched(current => ({ ...current, [target.url]: style }));
			refused.current.delete(target.url);
			saveFailureLog(withoutBasemapFailure(failureLogRef.current, target.url));
		} catch (err) {
			console.warn(`Basemap "${wanted}" still unavailable:`, err.message);
			if (isRefusal(err) && failureLogRef.current[target.url]) saveFailureLog({ ...failureLogRef.current, [target.url]: { status: err.status } });
		} finally {
			recovering.current = false;
		}
	};

	const wantedFailed = Boolean(failures[wanted]);
	const checkRecovery = useEffectEvent(() => {
		if (AppState.currentState === 'active') void recover();
	});

	useEffect(() => {
		if (!enabled || !wantedFailed) return undefined;

		const timer = setInterval(() => checkRecovery(), RECOVERY_CHECK_MS);

		return () => clearInterval(timer);
	}, [enabled, wantedFailed]);

	useOnResume(() => void recover({ now: true }));

	// Some styles are bundled or built locally; comparing the serialized form keeps the map from reloading an identical one when the config arrives.
	const localKey = useMemo(() => typeof activeBasemap.style === 'string' ? null : JSON.stringify(activeBasemap.style), [activeBasemap.style]);
	const localStyle = useMemo(() => localKey && JSON.parse(localKey), [localKey]);
	// Nothing is shown until it is known whether there are saved areas: the map would otherwise start with a style it then has to replace.
	const readyStyle = offlineAreas.loaded && !forbidden ? savedStyle ?? (url ? fetched[url] ?? null : localStyle) : null;

	useEffect(() => {
		if (!choice || active !== choice || !readyStyle) return;

		update({ basemap: choice });
		setChoice(undefined);
	}, [choice, active, readyStyle, update]);

	const translated = Boolean(savedStyle) || (activeBasemap.group === 'vector' && !activeBasemap.localizedByUrl);
	const localizedStyle = useMemo(() => readyStyle && translated ? localizeMapStyle(readyStyle, language) : readyStyle, [readyStyle, translated, language]);

	// While the next style is being fetched the previous one stays: without a style the map would be unmounted and come back at its launch position.
	// Its name stays with it, so the credits always belong to the map on screen.
	const shownStyle = useRef(null);
	if (localizedStyle) shownStyle.current = { name: active, style: localizedStyle };
	const { name: shownName = active, style = null } = shownStyle.current ?? {};
	const attribution = useMemo(() => {
		const credits = shownName === ESRI_HYBRID_NAME && style ? esriSourceCredits(style) : [];

		return credits.length ? `${ESRI_POWERED_BY} | ${credits.join(' | ')}` : attributions[shownName];
	}, [shownName, style, attributions]);
	const zoomLimits = toMaplibreZoomLimits(basemaps.byName(shownName)?.maxZoom);
	// The native map takes the style as text. Given an object, it would write out the whole of it again on every render of the screen.
	const mapStyle = useMemo(() => style && JSON.stringify(style), [style]);

	// A saved map whose key is gone is dropped (with a note), instead of failing on every launch.
	useEffect(() => {
		if (config && !config.isFallback && basemaps.isMissingKey(settings.basemap)) {
			showToast(t('basemap:missingApiKey', { name: settings.basemap }), { status: 'error', group: 'basemap' });
			update({ basemap: null });
		}
	}, [config, basemaps, settings.basemap, showToast, t, update]);

	// The native map reports only a style it cannot read, without a status. Tiles, glyphs and sources that fail are never reported.
	const handleStyleFailed = useCallback(() => fail(active), [fail, active]);

	const loading = !readyStyle;
	const basemapView = useMemo(() => ({ wanted, active, own, loading, usingFallback, followsDefault, failures, describeFailure }), [wanted, active, own, loading, usingFallback, followsDefault, failures, describeFailure]);

	return { basemaps, mapStyle, attribution, logo: basemaps.byName(shownName)?.logo, zoomLimits, handleStyleFailed, selectBasemap, previewBasemap, basemapView };
};
