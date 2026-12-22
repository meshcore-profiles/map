import { BASEMAP_CATEGORIES, basemapFailureKey, basemapItemState, isPublicKeyFailure, normalizeBasemapSelection, resolveBasemap, withBasemapFailure } from '/core/basemaps.js';
import { baseMapAttributions, baseMapInfo, catalog, getMaplibreBaseMapLayer, maplibreBaseMapOptions, maplibreBaseMaps, tileBaseMaps } from './basemaps.js';
import { t } from './i18n.js';
import { readStored, removeStored, writeStored } from './storage.js';
import { escapeHtml } from './pathtools.js';
import { createBasemapLogo } from './basemap-logo.js';
import { showToast, updateToast } from './toast.js';

const STORAGE_KEY = 'baseMapSelected';
const LOAD_TIMEOUT_MS = 20000;

// null stands for "follow the default", which is stored as no value, so the visitor gets a new default if it ever changes.
const saveSelection = name => {
	if (name === null) removeStored(STORAGE_KEY);
	else writeStored(STORAGE_KEY, name);
};

// Without a status from the layer, a lost connection is told apart from a rejected key by the browser's own state.
const failureStatus = err => err?.status ?? (navigator.onLine ? undefined : 0);

const listFormat = new Intl.ListFormat(window.MAP_CONFIG.languageCode);

const failureReason = (name, status) => t(basemapFailureKey(catalog, name, status), { status });

const ownKeysPath = () => [t('settings:title'), t('settings:tabs.maps.label'), t('settings:apiKeys.label')].map(escapeHtml).join(' &gt; ');

// Resolves when the layer has loaded; rejects with the HTTP status of the failing request when the layer reports one (0 = no answer).
const waitForLoad = (layer, name) => new Promise((resolve, reject) => {
	const listeners = [];
	const timer = setTimeout(() => fail(0), LOAD_TIMEOUT_MS);

	function finish(error) {
		clearTimeout(timer);
		for (const [target, event, handler] of listeners) target.off(event, handler);
		if (error) reject(error);
		else resolve();
	}

	function fail(status) {
		finish(Object.assign(new Error(`Base map "${name}" failed to load`), { status }));
	}

	const listen = (target, event, handler) => {
		listeners.push([target, event, handler]);
		target.on(event, handler);
	};

	listen(layer, 'remove', () => fail());

	if (maplibreBaseMapOptions[name]) {
		const glMap = layer.getMaplibreMap();
		if (!glMap) return fail();
		if (glMap.loaded()) return finish();

		listen(glMap, 'load', () => finish());
		listen(glMap, 'error', event => fail(event?.error?.status));
		return undefined;
	}

	const tileLayers = layer.getLayers ? layer.getLayers() : [layer];
	let pending = tileLayers.length;
	if (pending === 0) return finish();

	for (const tileLayer of tileLayers) {
		listen(tileLayer, 'tileerror', () => fail());
		listen(tileLayer, 'load', () => {
			pending -= 1;
			if (pending === 0) finish();
		});
	}
	return undefined;
});

export const initBasemapManager = ({ map, toggle, menu, onOpenKeys }) => {
	let selected = normalizeBasemapSelection(readStored(STORAGE_KEY));
	let failures = {};
	let requestId = 0;
	let attribution = null;
	const showLogo = createBasemapLogo(map);

	const state = () => resolveBasemap({ catalog, selected, failures });

	const showLayer = async (name, id) => {
		const layer = maplibreBaseMapOptions[name] ? await getMaplibreBaseMapLayer(name) : tileBaseMaps[name];
		if (id !== requestId) return false;

		for (const other of [...Object.values(tileBaseMaps), ...Object.values(maplibreBaseMaps)]) {
			if (other !== layer && map.hasLayer(other)) map.removeLayer(other);
		}

		const wasOnMap = map.hasLayer(layer);
		if (!wasOnMap) map.addLayer(layer);
		map.setMaxZoom(layer.options.maxZoom);

		if (attribution) map.attributionControl.removeAttribution(attribution);
		attribution = layer.options.esriAttribution || baseMapAttributions[name];
		map.attributionControl.addAttribution(attribution);
		showLogo(name);

		if (!wasOnMap) {
			try {
				await waitForLoad(layer, name);
			} catch (err) {
				if (id === requestId) throw err;
			}
		}
		return id === requestId;
	};

	// A failure is announced once per browser session (and map), not on every page load; choosing the map again resets it.
	const announcedKey = name => `basemapFailureAnnounced:${name}`;

	const wasAnnounced = name => {
		try {
			return sessionStorage.getItem(announcedKey(name)) === '1';
		} catch {
			return false;
		}
	};

	const setAnnounced = (name, value) => {
		try {
			if (value) sessionStorage.setItem(announcedKey(name), '1');
			else sessionStorage.removeItem(announcedKey(name));
		} catch { /* storage unavailable */ }
	};

	const announceFailures = (names, toast) => {
		const [wanted] = names;
		if (wasAnnounced(wanted)) {
			if (toast) toast.remove();
			return;
		}
		setAnnounced(wanted, true);

		const { active } = state();
		const reasons = names.map(name => failureReason(name, failures[name].status));
		const reason = new Set(reasons).size === 1 ? reasons[0] : names.map((name, i) => `${name} - ${reasons[i]}`).join('; ');
		const summary = active === wanted
			? t('basemap:allFailed', { reason })
			: t('basemap:fallback', { count: names.length, failed: listFormat.format(names), reason, fallback: active });
		const suggestOwnKeys = names.some(name => isPublicKeyFailure(catalog, name, failures[name].status));
		const message = suggestOwnKeys ? `${summary} ${t('basemap:ownKeyHint', { path: ownKeysPath() })}` : summary;

		if (toast) updateToast(toast, message, { status: 'error' });
		else showToast(message, { status: 'error' });
	};

	// Shows the active map; one that fails is recorded and the next is tried, so the visitor always ends up with a working map.
	// Failures are announced once the search is over, so a chain of failing maps gives a single message.
	// Resolves with the map that ended up shown, or null when a newer request took over.
	const apply = async ({ toast = null } = {}) => {
		const id = ++requestId;
		const failed = [];

		for (;;) {
			const { active } = state();
			render();

			try {
				if (!await showLayer(active, id)) {
					toast?.remove();
					return null;
				}

				if (failed.length) announceFailures(failed, toast);
				else if (toast) updateToast(toast, t('basemap:loaded'), { status: 'success' });
				return active;
			} catch (err) {
				if (id !== requestId) {
					toast?.remove();
					return null;
				}

				const status = failureStatus(err);
				console.error(`Base map "${active}" failed to load:`, err);

				const next = withBasemapFailure(failures, active, status);
				if (next === failures) {
					announceFailures(failed.length ? failed : [active], toast);
					return null;
				}

				failures = next;
				failed.push(active);
			}
		}
	};

	// Choosing a map also retries it if it failed earlier. null follows the default and is saved at once (it pins nothing);
	// a map of one's own is saved only once it has actually loaded.
	const choose = async name => {
		const target = name ?? catalog.defaultName;
		selected = name;
		setAnnounced(target, false);
		failures = Object.fromEntries(Object.entries(failures).filter(([failed]) => failed !== target));
		if (name === null) saveSelection(null);

		const toast = maplibreBaseMapOptions[target] && !maplibreBaseMaps[target] ? showToast(t('basemap:loading'), { duration: 0, status: 'loading' }) : null;
		const shown = await apply({ toast });
		if (name !== null && shown === name) saveSelection(name);
	};

	const typeBadge = group => `<small class="basemap-badge basemap-badge-type" title="${escapeHtml(t(`basemap:typeTooltip.${group}`))}">${escapeHtml(t(`basemap:types.${group}`))}</small>`;

	const defaultEntryHtml = () => {
		const { followsDefault } = state();
		const { active: name } = resolveBasemap({ catalog, selected: null, failures });
		const selectedNow = followsDefault;

		return `<li role="option" data-action="default" class="${['basemap-option', selectedNow ? 'active' : ''].join(' ').trim()}" aria-selected="${selectedNow}" title="${escapeHtml(baseMapInfo[name] ?? '')}"><span>${escapeHtml(t('basemap:default'))} <span class="basemap-default-name">(${escapeHtml(name)})</span></span><span class="basemap-badges">${typeBadge(catalog.listed.find(item => item.name === name).group)}</span></li>`;
	};

	const itemHtml = ({ name, disabled, group }) => {
		const label = escapeHtml(name);
		if (disabled) {
			return `<li class="locked" role="option" aria-disabled="true" data-action="keys" title="${escapeHtml(t('basemap:needsKey.tooltip'))}"><span>${label}</span><span class="basemap-badges"><small class="basemap-badge">${escapeHtml(t('basemap:needsKey.badge'))}</small>${typeBadge(group)}</span></li>`;
		}

		// The highlight is the visitor's selection (the default has its own entry above); a replacement shown because the selection failed only gets a marked frame.
		const { current, failed, shownInstead } = basemapItemState(name, state(), failures);
		const badges = `${failed ? `<small class="basemap-badge basemap-badge-warn">${escapeHtml(t('basemap:unavailable'))}</small>` : ''}${typeBadge(group)}`;

		return `<li role="option" data-basemap="${label}" class="${['basemap-option', current && 'active', shownInstead && 'shown', failed && 'unavailable'].filter(Boolean).join(' ')}" aria-selected="${current}" title="${escapeHtml(baseMapInfo[name] ?? '')}"><span>${label}</span><span class="basemap-badges">${badges}</span></li>`;
	};

	function render() {
		const { wanted, active, usingFallback } = state();

		const status = usingFallback
			? `<li class="basemap-status" role="status">${escapeHtml(t('basemap:using', { active, failed: wanted, reason: failureReason(wanted, failures[wanted]?.status) }))}</li>`
			: '';

		const groups = BASEMAP_CATEGORIES.map(category => {
			const items = catalog.listed.filter(item => item.category === category);
			return items.length ? `<li class="basemap-category" role="presentation">${escapeHtml(t(`basemap:categories.${category}`))}</li>${items.map(itemHtml).join('')}` : '';
		});

		menu.setAttribute('role', 'listbox');
		menu.innerHTML = status + defaultEntryHtml() + groups.join('');
		toggle.classList.toggle('warn', usingFallback);
		toggle.title = usingFallback ? t('basemap:using', { active, failed: wanted, reason: failureReason(wanted, failures[wanted]?.status) }) : t('basemap:change');
	}

	menu.addEventListener('click', event => {
		const row = event.target.closest('[data-action], li[data-basemap]');
		if (!row) return;

		menu.hidden = true;
		if (row.dataset.action === 'keys') onOpenKeys();
		else void choose(row.dataset.action === 'default' ? null : row.dataset.basemap);
	});

	// A saved map whose key is gone is dropped (with a note), instead of failing on every visit.
	if (selected && catalog.isMissingKey(selected)) {
		showToast(t('basemap:missingApiKey', { name: selected }), { status: 'info' });
		saveSelection(null);
		selected = null;
	}

	void apply();
};
