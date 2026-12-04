import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { basemapFailureKey, failuresByName, mergeApiKeys, OPENFREEMAP_NAME, resolveBasemap, withBasemapFailure } from '@meshcore-map/core/basemaps';
import { localizeMapStyle } from '@meshcore-map/core/map-language';
import { loadWithSavedCopy } from '@meshcore-map/core/saved-fallback';
import { SITES } from '@meshcore-map/core/sites';
import { tidyEsriStyle, toUnstoredStyle } from '@meshcore-map/core/vector-styles';
import { createBasemaps, GLYPHS_URL } from '../data/basemaps';
import { fetchMapDocument } from '../data/basemapStyle';
import { useI18n } from '../i18n';
import { useOfflineAreas } from '../state/OfflineAreasContext';
import { readJson, writeJson } from '../storage/files';
import { useToast } from '../ui/Toast';

// How long a slow connection may keep the map from showing the style it already has.
const SAVED_STYLE_GRACE_MS = 2000;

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

// A map whose data may not stay on the device: nothing is saved, so it needs a connection every time.
const loadUnstoredStyle = async ({ provider, url }) => {
	const style = await fetchStyle(url, { noStore: true });

	return toUnstoredStyle(provider === 'esri' ? tidyEsriStyle(style) : style, { glyphs: GLYPHS_URL, loadDocument: source => fetchMapDocument(source, { noStore: true }) });
};

// A copy is saved with its address, which changes with the key, the region and, for some maps, the language. Earlier versions saved the bare style.
const readSavedStyle = async (name, url) => {
	const saved = await readJson(styleFile(name));
	if (!saved) return null;

	return saved.style ? { value: saved.style, current: saved.url === url } : { value: saved, current: false };
};

const loadStoredStyle = (name, url, onLateRefusal) => loadWithSavedCopy({
	load: () => fetchStyle(url),
	readSaved: () => readSavedStyle(name, url),
	save: style => writeJson(styleFile(name), { url, style }).catch(err => console.warn('Basemap style not saved:', err.message)),
	graceMs: SAVED_STYLE_GRACE_MS,
	onLateRefusal,
});

// enabled: false holds back fetching a style while no map is shown.
export const useBasemap = ({ config, settings, update, enabled = true }) => {
	const { t, tRaw } = useI18n();
	const showToast = useToast();

	const attributions = useMemo(() => tRaw('map:tilesAttribution') ?? {}, [tRaw]);
	// The app's own keys from the server, replaced by the ones the user entered.
	const language = settings.mapLanguage ?? SITES[settings.region].mapLanguage;
	const basemaps = useMemo(() => createBasemaps(mergeApiKeys(config?.basemaps, settings.apiKeys), settings.region, language, attributions), [config, settings.apiKeys, settings.region, language, attributions]);
	// Addresses that failed to load in this session. The wanted map is replaced only for the session: saving the fallback would keep the app on it for good, even after the keys are fixed or the network is back.
	const [failureLog, setFailureLog] = useState({});
	// The native side can report one failing style several times, so a failure is recognized against the latest value, not the one of the last render.
	const failureLogRef = useRef(failureLog);
	// The maps the user has already been told about. Switching the region may fail the same map at another address, which needs no second message.
	const announced = useRef(new Set());
	const saveFailureLog = useCallback(log => {
		failureLogRef.current = log;
		setFailureLog(log);
	}, []);
	const failures = useMemo(() => failuresByName(basemaps, failureLog), [basemaps, failureLog]);
	// The styles loaded in this session, by address.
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
	// The user's own map, which a preview does not change.
	const own = useMemo(() => resolveBasemap({ catalog: basemaps, selected: chosen, failures }).active, [basemaps, chosen, failures]);
	const activeBasemap = basemaps.byName(active);
	// With saved areas OpenFreeMap is drawn with the style they were saved with, which needs no request.
	const offlineAreas = useOfflineAreas();
	const savedStyle = active === OPENFREEMAP_NAME ? offlineAreas.style : null;
	const url = !savedStyle && typeof activeBasemap.style === 'string' ? activeBasemap.style : null;

	const failureText = useCallback((name, status) => t(basemapFailureKey(basemaps, name, status), { status }), [basemaps, t]);
	const describeFailure = useCallback(name => failures[name] ? failureText(name, failures[name].status) : null, [failures, failureText]);

	const fail = useCallback((name, status) => {
		const next = withBasemapFailure(failureLogRef.current, basemaps.byName(name).url, status);
		if (next === failureLogRef.current) return;

		saveFailureLog(next);
		if (announced.current.has(name)) return;

		announced.current.add(name);
		const reason = failureText(name, status);
		const { active: fallback } = resolveBasemap({ catalog: basemaps, selected, failures: failuresByName(basemaps, next) });
		const message = fallback === name ? t('map:basemapAllFailed', { reason }) : t('map:basemapFallback', { failed: name, reason, fallback });
		showToast(message, { status: 'error', group: 'basemap' });
	}, [basemaps, selected, saveFailureLog, failureText, showToast, t]);

	const retry = useCallback(name => {
		const retried = basemaps.byName(name)?.url;
		announced.current.delete(name);
		saveFailureLog(Object.fromEntries(Object.entries(failureLogRef.current).filter(([failed]) => failed !== retried)));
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

	// The map fails like any other, though its saved style was shown in the meantime. By then the address may belong to no map any more.
	const refuseLate = useEffectEvent((name, address, status) => {
		if (basemaps.byName(name)?.url !== address) return;

		refused.current.add(address);
		fail(name, status);
	});

	useEffect(() => {
		if (!enabled || !offlineAreas.loaded || !url || fetched[url]) return undefined;

		let canceled = false;
		(activeBasemap.onlineOnly ? loadUnstoredStyle(activeBasemap) : loadStoredStyle(active, url, err => refuseLate(active, url, err.status)))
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

	// Raster styles are built locally; comparing the serialized form keeps the map from reloading an identical one when the config arrives.
	const rasterKey = typeof activeBasemap.style === 'string' ? null : JSON.stringify(activeBasemap.style);
	const rasterStyle = useMemo(() => rasterKey && JSON.parse(rasterKey), [rasterKey]);
	// Nothing is shown until it is known whether there are saved areas: the map would otherwise start with a style it then has to replace.
	const readyStyle = offlineAreas.loaded ? savedStyle ?? (url ? fetched[url] ?? null : rasterStyle) : null;

	useEffect(() => {
		if (!choice || active !== choice || !readyStyle) return;

		update({ basemap: choice });
		setChoice(undefined);
	}, [choice, active, readyStyle, update]);

	// Vector maps get their labels in the chosen language (raster tiles come with the names drawn in).
	const translated = Boolean(savedStyle) || (typeof activeBasemap.style === 'string' && !activeBasemap.localizedByUrl);
	const localizedStyle = useMemo(() => readyStyle && translated ? localizeMapStyle(readyStyle, language) : readyStyle, [readyStyle, translated, language]);

	// While the next style is being fetched the previous one stays: without a style the map would be unmounted and come back at its launch position.
	const shownStyle = useRef(null);
	if (localizedStyle) shownStyle.current = localizedStyle;
	const mapStyle = localizedStyle ?? shownStyle.current;

	// A saved map whose key is gone is dropped (with a note), instead of failing on every launch.
	useEffect(() => {
		if (config && !config.isFallback && basemaps.isMissingKey(settings.basemap)) {
			showToast(t('map:basemapMissingApiKey', { name: settings.basemap }), { status: 'error', group: 'basemap' });
			update({ basemap: null });
		}
	}, [config, basemaps, settings.basemap, showToast, t, update]);

	// A tile or glyph request failing later reaches us from the native map, without a status.
	const handleStyleFailed = useCallback(() => fail(active), [fail, active]);

	const loading = !readyStyle;
	const basemapView = useMemo(() => ({ wanted, active, own, loading, usingFallback, followsDefault, failures, describeFailure }), [wanted, active, own, loading, usingFallback, followsDefault, failures, describeFailure]);

	return { basemaps, mapStyle, attribution: attributions[active], logo: basemaps.byName(active)?.logo, handleStyleFailed, selectBasemap, previewBasemap, basemapView };
};
