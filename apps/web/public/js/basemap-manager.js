import { BASEMAP_CATEGORIES, basemapFailureKey, basemapItemState, FORBIDDEN_STATUS, isPublicKeyFailure, normalizeBasemapSelection, resolveBasemap, withBasemapFailure } from '/core/basemaps.js';
import { basemapInfo, catalog, loadBasemap, needsStyleDownload, showBasemap } from './basemaps.js';
import { t } from './i18n.js';
import { readStored, removeStored, writeStored } from './storage.js';
import { createBasemapCredits } from './map-controls.js';
import { initMapPerspective } from './map-perspective.js';
import { escapeHtml } from '/core/node-utils.js';
import { readFlag, writeFlag } from './preferences.js';
import { showToast, updateToast } from './toast.js';

const STORAGE_KEY = 'baseMapSelected';
const TILT_HINT_KEY = 'tiltHintShown';
const TILT_HINT_MS = 12000;

// null stands for "follow the default", which is stored as no value, so the visitor gets a new default if it ever changes.
const saveSelection = name => {
	if (name === null) removeStored(STORAGE_KEY);
	else writeStored(STORAGE_KEY, name);
};

// Without a status from the map, a lost connection is told apart from a rejected key by the browser's own state.
const failureStatus = err => err?.status ?? (navigator.onLine ? undefined : 0);

const listFormat = new Intl.ListFormat(window.MAP_CONFIG.languageCode);

const failureReason = (name, status) => t(basemapFailureKey(catalog, name, status), { status });

const ownKeysPath = () => [t('settings:title'), t('settings:tabs.maps.label'), t('settings:apiKeys.label')].map(escapeHtml).join(' &gt; ');

// startZoom: the zoom of the link or the saved view the map opens with, undefined for the default view. startCamera: see map-perspective.js.
export const initBasemapManager = ({ map, toggle, menu, closeMenu, startZoom, startCamera, onOpenKeys }) => {
	let selected = normalizeBasemapSelection(readStored(STORAGE_KEY));
	let failures = {};
	let requestId = 0;
	// The map on the screen: { name, loaded: promise }, null once it failed.
	let shown = null;
	const showCredits = createBasemapCredits(map, { creditsPosition: 'bottom-left', logoPosition: 'bottom-left' });
	const notifyPerspective = message => {
		if (message === 'failed') {
			showToast(t('basemap:view.failed'), { status: 'error' });
		} else if (!readFlag(TILT_HINT_KEY, false)) {
			writeFlag(TILT_HINT_KEY, true);
			showToast(t('basemap:view.hint'), { status: 'info', duration: TILT_HINT_MS });
		}
	};
	const perspective = initMapPerspective({ map, menu, closeMenu, showCredits, notify: notifyPerspective, startZoom, startCamera });
	const list = menu.querySelector('ul');

	const state = () => resolveBasemap({ catalog, selected, failures });

	const show = async (name, id) => {
		const basemap = await loadBasemap(name);
		if (id !== requestId) return false;

		if (shown?.name !== name) {
			shown = { name, loaded: showBasemap(map, name, perspective.prepare(name, basemap)) };
		}
		try {
			await shown.loaded;
		} catch (err) {
			if (id !== requestId) return false;

			shown = null;
			throw err;
		}
		if (id !== requestId) return false;
		// The other maps have shading of their own, or show the relief in the pictures.
		perspective.ready(name, { ...basemap, needsShading: catalog.byName(name).category === 'maps' });
		return true;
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
		const allForbidden = names.every(name => failures[name].status === FORBIDDEN_STATUS);
		const summary = active === wanted
			? t('basemap:allFailed', { reason })
			: t(allForbidden ? 'basemap:forbidden' : 'basemap:fallback', { count: names.length, failed: listFormat.format(names), reason, fallback: active });
		const status = allForbidden ? 'info' : 'error';
		const suggestOwnKeys = names.some(name => isPublicKeyFailure(catalog, name, failures[name].status));
		const message = suggestOwnKeys ? `${summary} ${t('basemap:ownKeyHint', { path: ownKeysPath() })}` : summary;

		if (toast) updateToast(toast, message, { status });
		else showToast(message, { status });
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
				if (!await show(active, id)) {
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

		const toast = needsStyleDownload(target) ? showToast(t('basemap:loading'), { duration: 0, status: 'loading' }) : null;
		const applied = await apply({ toast });
		if (name !== null && applied === name) saveSelection(name);
	};

	const typeBadge = group => `<small class="basemap-badge basemap-badge-type" title="${escapeHtml(t(`basemap:typeTooltip.${group}`))}">${escapeHtml(t(`basemap:types.${group}`))}</small>`;

	const defaultEntryHtml = () => {
		const { followsDefault } = state();
		const { active: name } = resolveBasemap({ catalog, selected: null, failures });

		return `<li role="option" data-action="default" class="basemap-option${followsDefault ? ' active' : ''}" aria-selected="${followsDefault}" title="${escapeHtml(basemapInfo[name] ?? '')}"><span>${escapeHtml(t('basemap:default'))} <span class="basemap-default-name">(${escapeHtml(name)})</span></span><span class="basemap-badges">${typeBadge(catalog.byName(name).group)}</span></li>`;
	};

	const itemHtml = ({ name, disabled, group }) => {
		const label = escapeHtml(name);
		if (disabled) {
			return `<li class="locked" role="option" aria-disabled="true" data-action="keys" title="${escapeHtml(t('basemap:needsKey.tooltip'))}"><span>${label}</span><span class="basemap-badges"><small class="basemap-badge">${escapeHtml(t('basemap:needsKey.badge'))}</small>${typeBadge(group)}</span></li>`;
		}

		// The highlight is the visitor's selection (the default has its own entry above); a replacement shown because the selection failed only gets a marked frame.
		const { current, failed, shownInstead } = basemapItemState(name, state(), failures);
		const badges = `${failed ? `<small class="basemap-badge basemap-badge-warn">${escapeHtml(t('basemap:unavailable'))}</small>` : ''}${typeBadge(group)}`;

		return `<li role="option" data-basemap="${label}" class="${['basemap-option', current && 'active', shownInstead && 'shown', failed && 'unavailable'].filter(Boolean).join(' ')}" aria-selected="${current}" title="${escapeHtml(basemapInfo[name] ?? '')}"><span>${label}</span><span class="basemap-badges">${badges}</span></li>`;
	};

	function render() {
		const { wanted, active, usingFallback } = state();

		const wantedStatus = failures[wanted]?.status;
		const describeFallback = () => wantedStatus === FORBIDDEN_STATUS
			? t('basemap:forbidden', { count: 1, failed: wanted, fallback: active })
			: t('basemap:using', { active, failed: wanted, reason: failureReason(wanted, wantedStatus) });
		const fallbackText = usingFallback ? describeFallback() : null;
		const status = fallbackText ? `<li class="basemap-status" role="status">${escapeHtml(fallbackText)}</li>` : '';

		const groups = BASEMAP_CATEGORIES.map(category => {
			const items = catalog.listed.filter(item => item.category === category);
			return items.length ? `<li class="basemap-category" role="presentation">${escapeHtml(t(`basemap:categories.${category}`))}</li>${items.map(itemHtml).join('')}` : '';
		});

		list.innerHTML = status + defaultEntryHtml() + groups.join('');
		toggle.classList.toggle('warn', usingFallback);
		toggle.title = fallbackText ?? t('basemap:change');
	}

	menu.addEventListener('click', event => {
		const row = event.target.closest('[data-action], li[data-basemap]');
		if (!row) return;

		closeMenu();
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

	return { onView: perspective.onView, getCamera: perspective.getCamera };
};
