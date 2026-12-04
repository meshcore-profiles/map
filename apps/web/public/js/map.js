/* global L */
import * as ntools from './node-utils.js';
import { CLUSTERING_ZOOM, collectFilteredNodes as collectFilteredNodesCore, countByType, createDefaultFilters } from '/core/nodes.js';
import { parseCoverage, parseMeasure, parsePreviewNodes, parseTerrain } from '/core/links.js';
import { readStored, readStoredJson, writeStored } from './storage.js';
import { t, tRaw, plural } from './i18n.js';
import { initApiKeySettings } from './api-keys.js';
import { initModal } from './modal.js';
import { initMeshCoreMapBanner, initTelemavixBanner } from './app-banner.js';
import { initTouchHints } from './touch-hints.js';
import { initDataSettings } from './settings-data.js';
import { initSettingsTabs } from './settings-tabs.js';
import { initMapLanguageSetting, readFlag, readSavedView, saveView, writeFlag } from './preferences.js';
import { initNodeDeletionDialog } from './node-deletion.js';
import { initRadioFilters } from './radio-filters.js';
import { loadRadioFilters } from '/core/radio-filter-utils.js';
import { buildFilterParams, parseSharedFilters } from '/core/filter-share.js';
import { normalizeElevationSource } from '/core/elevation-providers.js';
import { initLegendPanel } from './legend.js';
import { initLoadingOverlay } from './loading.js';
import { initRegionWarning } from './region-warning.js';
import { initStatsModal } from './stats.js';
import { initChangelogModal } from './changelog.js';
import { initMeasureTool } from './measure.js';
import { initRouteTool } from './route.js';
import { initTerrainTool } from './terrain.js';
import { initCoverageTool } from './coverage.js';
import { getShareUrl, timeAgo } from './node-popup.js';
import { getPresets } from './radio-presets.js';
import { copyText, escapeHtml } from './pathtools.js';
import { initBasemapManager } from './basemap-manager.js';
import { showToast, updateToast, showActionToast, dismissToast } from './toast.js';
import { apiUrl, initNodeDownload } from './node-download.js';
import { createNodeLayer } from './node-layer.js';
import { initNodeView } from './node-view.js';
import { initNodeActions } from './node-actions.js';
import { initSearch } from './search.js';
import { initLanguageMenu } from './language-menu.js';
import { positionDropdown } from './dropdown-position.js';

const urlParams = Object.fromEntries(new URLSearchParams(location.search));
let initialView = window.MAP_CONFIG.defaultView;
let rememberView = readFlag('rememberView', false);
if (Number(urlParams.lat) && Number(urlParams.lon) && Number(urlParams.zoom)) {
	initialView = urlParams;
} else if (rememberView) {
	// A link with a position wins; otherwise the map returns to where it was left.
	initialView = readSavedView() ?? initialView;
}

const map = L.map('map', {
	minZoom: 2,
	maxZoom: 20,
	zoomSnap: 0.25,
	maxBounds: [
		[-90, -180],
		[90, 200],
	],
	zoomControl: false,
}).setView([initialView.lat, initialView.lon], initialView.zoom);

map.attributionControl.setPrefix(false);
map.attributionControl.setPosition('bottomleft');
L.DomEvent.disableScrollPropagation(map.attributionControl.getContainer());

const loading = initLoadingOverlay();
const regionWarning = initRegionWarning({ apiUrl });
initNodeDeletionDialog();
initNodeActions();
const statsCounts = document.getElementById('stats-counts');
const regionToggle = document.getElementById('region-toggle');
const regionToggleLabel = document.getElementById('region-toggle-label');
const basemapToggle = document.getElementById('basemap-toggle');
const basemapMenu = document.getElementById('basemap-menu');
const settingsModal = initModal('settings-toggle', 'settings-overlay');
const closeFiltersOnApplyCheckbox = document.getElementById('setting-close-filters-on-apply');
const elevationSourceSelect = document.getElementById('setting-elevation-source');
const elevationSourceDesc = document.getElementById('setting-elevation-desc');
const coverageStyleSelect = document.getElementById('setting-coverage-style');
if (window.MAP_CONFIG.features?.appBanner) initMeshCoreMapBanner();
initTelemavixBanner();
initTouchHints();
const settingsTabs = initSettingsTabs(document.getElementById('settings-tabs'));
initBasemapManager({
	map,
	toggle: basemapToggle,
	menu: basemapMenu,
	onOpenKeys: () => {
		settingsModal.open();
		settingsTabs.selectById('maps');
	},
});
initApiKeySettings({ container: document.getElementById('setting-api-keys'), saveButton: document.getElementById('setting-api-keys-save') });
const legendPanelUi = initLegendPanel();
const filterToggle = document.getElementById('filter-toggle');
const filterActiveDot = document.getElementById('filter-active-dot');
const filterMenu = document.getElementById('node-filter');
const fromDateInput = document.getElementById('from-date');
const fromInsertDateInput = document.getElementById('from-insert-date');
const clusteringZoomInput = document.getElementById('clustering-zoom');
const clusteringZoomValue = document.getElementById('clustering-zoom-value');
const filtersSummary = document.getElementById('filters-summary');
const filtersShareBtn = document.getElementById('filters-share');
const clearFiltersBtn = document.getElementById('clear-filters-btn');
const restoreFiltersBtn = document.getElementById('restore-filters-btn');
const applyFiltersBtn = document.getElementById('apply-filters-btn');
const nodeTypeCheckboxes = [...document.querySelectorAll('.node-type-checkbox')];
const legendUpdatedAtEl = document.getElementById('legend-updated-at');

let hapticsEnabled = readFlag('haptics', true);
const vibrate = (duration = 10) => {
	if (hapticsEnabled && navigator.vibrate) navigator.vibrate(duration);
};

document.addEventListener('click', e => {
	if (e.target.closest('button, a, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="date"], #search-results li, #basemap-menu li, #stats-repeater-list li, .modal-overlay')) vibrate();
}, { passive: true });

const storedRegion = readStored('regionSelected');

const FILTERS_STORAGE_KEY = 'savedFilters';

const loadSavedFilters = () => readStoredJson(FILTERS_STORAGE_KEY) ?? {};

const sharedFilters = parseSharedFilters(urlParams);
let filtersFromLink = sharedFilters !== null;
const initialFilters = sharedFilters ?? loadSavedFilters();
const initialRegion = sharedFilters?.region ?? storedRegion;

const state = {
	region: regionToggle && (initialRegion === 'all' || initialRegion === 'pl') ? initialRegion : window.MAP_CONFIG.defaultRegion,
	nodeFilter: initialFilters.nodeFilter ?? createDefaultFilters().nodeFilter,
	radioFilters: loadRadioFilters(initialFilters),
	fromDate: initialFilters.fromDate ?? '',
	fromInsertDate: initialFilters.fromInsertDate ?? '',
	clusteringZoom: initialFilters.clusteringZoom ?? CLUSTERING_ZOOM.default,
	nodes: [],
	nodesByType: {},
	filteredNodes: [],
};

const saveFiltersToStorage = () => {
	if (filtersFromLink) return;

	writeStored(FILTERS_STORAGE_KEY, JSON.stringify({
		nodeFilter: state.nodeFilter,
		radioFilters: state.radioFilters,
		fromDate: state.fromDate,
		fromInsertDate: state.fromInsertDate,
		clusteringZoom: state.clusteringZoom,
	}));
};

function updateClusteringSlider() {
	const value = Number(clusteringZoomInput.value);
	const min = Number(clusteringZoomInput.min);
	const max = Number(clusteringZoomInput.max);
	const progress = (value - min) / (max - min) * 100;

	clusteringZoomValue.value = value;
	clusteringZoomInput.style.setProperty('--range-progress', `${progress}%`);
}

nodeTypeCheckboxes.forEach(cb => { cb.checked = state.nodeFilter.includes(cb.value); });
fromDateInput.value = state.fromDate;
fromInsertDateInput.value = state.fromInsertDate;
clusteringZoomInput.value = state.clusteringZoom;
updateClusteringSlider();

const clusterLabel = count => `${count} ${plural(count, tRaw('map:nodeUnit'))}`;

// A shown set of nodes replaces the whole map (the rest is hidden); clearing it brings the filtered nodes back.
let focusedNodes = null;
let highlightToast = null;

const clearHighlight = () => {
	if (!focusedNodes) return;

	focusedNodes = null;
	refreshMap();
};

const showNodesHighlight = (nodes, message, onClose = clearHighlight) => {
	if (highlightToast) dismissToast(highlightToast);

	if (!nodes.length) {
		clearHighlight();
		showToast(t('map:noNodesInPeriod'), { status: 'info' });
		return;
	}

	focusedNodes = nodes;
	refreshMap();
	map.fitBounds(L.latLngBounds(nodes.map(node => [node.lat, node.lon])), { padding: [60, 60], maxZoom: 15 });

	message ??= t('map:highlightedNodes', { count: nodes.length, unit: plural(nodes.length, tRaw('map:newNodeUnit')) });
	highlightToast = showActionToast(message, { status: 'info', onClose });
};

let activePicker = null;
const setPicker = handlers => {
	activePicker = handlers;
	return () => { if (activePicker === handlers) activePicker = null; };
};

const statsModal = initStatsModal({
	getNodes: () => state.nodes,
	getRepeaters: () => state.nodesByType[2] || [],
	escapeHtml,
	timeAgo,
	onFocusNode: node => showNode(node),
	onShowOnMap: nodes => showNodesHighlight(nodes),
});

// The changelog is reached from the legend and from the version in the settings; closing it returns to where it was opened from.
const reopenLegend = () => legendPanelUi.open();
let afterChangelog = reopenLegend;
const changelogModal = initChangelogModal({
	onDismiss: () => {
		const back = afterChangelog;
		afterChangelog = reopenLegend;
		back();
	},
});
document.getElementById('settings-version').addEventListener('click', () => {
	afterChangelog = () => settingsModal.open();
	settingsModal.close();
	changelogModal.open();
});
const measureTool = initMeasureTool({ map, setPicker, escapeHtml, getNodes: () => state.nodes, showToast });
const routeTool = initRouteTool({ map, getNodes: () => state.nodes, escapeHtml });
let elevationSource = normalizeElevationSource(readStored('elevationSource'));
const terrainTool = initTerrainTool({ map, setPicker, getNodes: () => state.nodes, showToast, getElevationSource: () => elevationSource });
const COVERAGE_STYLES = ['tiles', 'lines'];
const savedCoverageStyle = readStored('coverageStyle');
let coverageStyle = COVERAGE_STYLES.includes(savedCoverageStyle) ? savedCoverageStyle : 'tiles';
const coverageTool = initCoverageTool({ map, setPicker, getNodes: () => state.nodes, showToast, getElevationSource: () => elevationSource, getLayerStyle: () => coverageStyle, getPresets });

const closableTools = [settingsModal, legendPanelUi, statsModal, changelogModal, measureTool, routeTool, terrainTool, coverageTool];
for (const a of closableTools) {
	for (const b of closableTools) {
		if (a !== b) a.toggle.addEventListener('click', () => b.close());
	}
}

document.getElementById('settings-close-btn').addEventListener('click', () => settingsModal.close());
document.getElementById('legend-close-btn').addEventListener('click', () => legendPanelUi.close());
document.getElementById('stats-close-btn').addEventListener('click', () => statsModal.close());
document.getElementById('changelog-close-btn').addEventListener('click', () => changelogModal.dismiss());

const buildViewQuery = ({ withFilters }) => {
	const center = map.getCenter();
	const query = new URLSearchParams({
		lat: center.lat.toFixed(4),
		lon: center.lng.toFixed(4),
		zoom: map.getZoom(),
	});

	if (withFilters) {
		for (const [key, value] of buildFilterParams(state, { includeRegion: Boolean(regionToggle) })) query.set(key, value);
	}

	return query.toString().replaceAll('%2C', ',');
};

let openedNode = null;

const syncUrlParams = () => {
	if (openedNode) return history.replaceState({}, '', getShareUrl(openedNode));
	history.replaceState({}, '', `${location.pathname}?${buildViewQuery({ withFilters: filtersFromLink })}`);
};

const nodeLayer = createNodeLayer({ map, clusterLabel });

const nodeView = initNodeView({
	map,
	getMarker: node => nodeLayer.reveal(node),
	onChange: node => {
		openedNode = node;
		syncUrlParams();
	},
});

nodeLayer.onNodeClick(node => {
	vibrate();
	if (activePicker?.onNode) activePicker.onNode(node);
	else nodeView.show(node);
});

map.on('click', e => {
	if (activePicker?.onMap) activePicker.onMap(e.latlng);
});

function refreshMap() {
	nodeLayer.setNodes(focusedNodes ?? state.filteredNodes, state.clusteringZoom);
}

const search = initSearch({ getNodes: () => state.filteredNodes, onSelect: node => showNode(node) });

function showNode(node) {
	if (focusedNodes) {
		clearHighlight();
		if (highlightToast) dismissToast(highlightToast);
	}

	map.setView([node.lat, node.lon], 19, { animate: false });

	nodeView.show(node, { center: true });
	search.clear();
}

const updateRegionToggleUI = () => {
	if (!regionToggle) return;

	const showingAll = state.region === 'all';
	regionToggle.classList.toggle('active', showingAll);
	const regionToggleTitle = showingAll ? t('map:showPolandOnly') : t('map:showAllWorld');
	regionToggle.title = regionToggleTitle;
	regionToggle.setAttribute('aria-label', regionToggleTitle);
	regionToggleLabel.textContent = showingAll ? t('map:allNodesLabel') : t('map:polandOnlyLabel');
};

const updateFiltersActiveUI = () => {
	const active = state.nodes.length !== state.filteredNodes.length;
	filterToggle.classList.toggle('active', active);
	filterActiveDot.hidden = !active;
};

const renderStats = () => {
	if (!state.nodes.length) {
		statsCounts.innerHTML = '';
		return;
	}

	const nodes = state.filteredNodes;
	const { clients, repeaters, roomServers } = countByType(nodes);

	statsCounts.innerHTML = `
		<span class="pointer-help" title="${t('map:totalCountTooltip')}"><span class="stats-total-label">${t('map:totalLabel')}</span><b>${nodes.length}</b></span>&nbsp;|
		<svg class="icon icon-filled pointer-help"><title>${t('map:clientsCountTooltip')}</title><use href="/icons/node-types.svg#client-plain"></use></svg><b>${clients}</b>&nbsp;|
		<svg class="icon icon-filled pointer-help"><title>${t('map:repeatersCountTooltip')}</title><use href="/icons/node-types.svg#repeater-plain"></use></svg><b>${repeaters}</b>&nbsp;|
		<svg class="icon icon-filled pointer-help"><title>${t('map:roomServersCountTooltip')}</title><use href="/icons/node-types.svg#room-server-plain"></use></svg><b>${roomServers}</b>`;

	statsModal.render();
};

let previewKeys = null;

const collectFilteredNodes = () => previewKeys
	? state.nodes.filter(node => previewKeys.has(node.public_key))
	: collectFilteredNodesCore(state, state.nodesByType);

const numberFormat = new Intl.NumberFormat(window.MAP_CONFIG.languageCode);
let summaryTimer = 0;

const updateFilterButtons = () => {
	const pristine = buildFilterParams(state).size === 0;
	filtersShareBtn.disabled = pristine;
	clearFiltersBtn.disabled = pristine;
};

const renderFilterSummary = matching => {
	const total = state.nodes.length;

	updateFilterButtons();
	filtersSummary.hidden = total === 0;
	filtersSummary.textContent = t('filters:summary', { matching: numberFormat.format(matching), total: numberFormat.format(total) });
};

const scheduleFilterSummary = () => {
	clearTimeout(summaryTimer);
	summaryTimer = setTimeout(() => renderFilterSummary(collectFilteredNodes().length), 120);
};

const runFilterPass = () => {
	clearTimeout(summaryTimer);

	state.filteredNodes = collectFilteredNodes();
	renderFilterSummary(state.filteredNodes.length);
	refreshMap();
	syncUrlParams();
	updateFiltersActiveUI();
	search.render();
	renderStats();
	saveFiltersToStorage();
};

let filterToast = null;

const applyFilters = ({ silent = false } = {}) => {
	if (silent) {
		runFilterPass();
		return;
	}

	filterToast = filterToast?.isConnected
		? updateToast(filterToast, t('filters:updating'), { duration: 0, status: 'loading' })
		: showToast(t('filters:updating'), { duration: 0, status: 'loading' });

	requestAnimationFrame(() => requestAnimationFrame(() => {
		try {
			runFilterPass();
			updateToast(filterToast, t('filters:updated'), { status: 'success' });
		} catch (err) {
			console.error('Failed to update data:', err);
			updateToast(filterToast, t('filters:updateFailed'), { status: 'error' });
		}
	}));
};

const radioFilters = initRadioFilters(state, { onChange: scheduleFilterSummary });

const applyFilterSettings = settings => {
	state.nodeFilter = settings.nodeFilter ?? createDefaultFilters().nodeFilter;
	state.radioFilters = loadRadioFilters(settings);
	state.fromDate = settings.fromDate ?? '';
	state.fromInsertDate = settings.fromInsertDate ?? '';
	state.clusteringZoom = settings.clusteringZoom ?? CLUSTERING_ZOOM.default;

	nodeTypeCheckboxes.forEach(cb => { cb.checked = state.nodeFilter.includes(cb.value); });
	fromDateInput.value = state.fromDate;
	fromInsertDateInput.value = state.fromInsertDate;
	clusteringZoomInput.value = state.clusteringZoom;
	updateClusteringSlider();
	document.getElementById('freq-filter-search').value = '';
	radioFilters.render();
};

const clearFilters = () => {
	applyFilterSettings({});
	applyFilters();
};

const nodeDownload = initNodeDownload({ loading });

const renderLegendUpdatedAt = dataUpdatedAt => {
	legendUpdatedAtEl.textContent = dataUpdatedAt ? ntools.formatTime(new Date(dataUpdatedAt)) : '-';
};

const loadRegion = async region => {
	const data = await nodeDownload.download(region);
	if (!data) return false;

	state.nodesByType = data.byType;
	state.nodes = data.nodes;
	radioFilters.render(data.radioOptions);
	renderLegendUpdatedAt(data.dataUpdatedAt);
	return true;
};

const setRegion = async region => {
	if (region === state.region) return;

	const cached = nodeDownload.has(region);
	if (!await loadRegion(region)) return;

	state.region = region;
	writeStored('regionSelected', region);
	updateRegionToggleUI();
	applyFilters({ silent: !cached });
};

const closeFilters = () => {
	filterMenu.hidden = true;
	filterToggle.setAttribute('aria-expanded', 'false');
};

filterToggle.addEventListener('click', () => {
	if (!filterMenu.hidden) {
		closeFilters();
		return;
	}

	filterMenu.hidden = false;
	filterToggle.setAttribute('aria-expanded', 'true');
	positionDropdown(filterMenu);
});

document.getElementById('filters-close').addEventListener('click', () => {
	closeFilters();
	filterToggle.focus();
});

filterMenu.addEventListener('keydown', e => {
	if (e.key !== 'Escape') return;

	closeFilters();
	filterToggle.focus();
});

nodeTypeCheckboxes.forEach(checkbox => {
	checkbox.addEventListener('change', () => {
		state.nodeFilter = nodeTypeCheckboxes.filter(cb => cb.checked).map(cb => cb.value);
		scheduleFilterSummary();
	});
});

fromDateInput.addEventListener('change', () => {
	state.fromDate = fromDateInput.value;
	scheduleFilterSummary();
});

fromInsertDateInput.addEventListener('change', () => {
	state.fromInsertDate = fromInsertDateInput.value;
	scheduleFilterSummary();
});

filtersShareBtn.addEventListener('click', () => {
	void copyText(`${location.origin}${location.pathname}?${buildViewQuery({ withFilters: true })}`, showToast, t('filters:linkCopied'));
});

clusteringZoomInput.addEventListener('input', () => {
	state.clusteringZoom = Number(clusteringZoomInput.value);
	updateClusteringSlider();
	updateFilterButtons();
});

clusteringZoomInput.addEventListener('change', () => {
	refreshMap();
	syncUrlParams();
	saveFiltersToStorage();
});

closeFiltersOnApplyCheckbox.checked = readFlag('closeFiltersOnApply', true);

closeFiltersOnApplyCheckbox.addEventListener('change', () => {
	writeFlag('closeFiltersOnApply', closeFiltersOnApplyCheckbox.checked);
});

const ELEVATION_SOURCE_DESC_KEYS = {
	sefinek: 'settings:elevationSefinekDesc',
	'open-elevation': 'settings:elevationOpenElevationDesc',
	'open-meteo': 'settings:elevationOpenMeteoDesc',
};

const updateElevationSourceDesc = () => {
	const sourceDescKey = ELEVATION_SOURCE_DESC_KEYS[elevationSource];
	elevationSourceDesc.textContent = sourceDescKey ? `${t('settings:elevationDesc')}\n${t(sourceDescKey)}` : t('settings:elevationDesc');
};

elevationSourceSelect.value = elevationSource;
updateElevationSourceDesc();

elevationSourceSelect.addEventListener('change', () => {
	elevationSource = elevationSourceSelect.value;
	writeStored('elevationSource', elevationSource);
	updateElevationSourceDesc();
});

const scaleControl = L.control.scale({ imperial: false, position: 'bottomleft' });

// A checkbox stored as a flag in localStorage; onChange also receives the initial value.
const bindFlagSetting = (id, key, fallback, onChange) => {
	const input = document.getElementById(id);
	input.checked = readFlag(key, fallback);
	onChange(input.checked);
	input.addEventListener('change', () => {
		writeFlag(key, input.checked);
		onChange(input.checked);
	});
};

bindFlagSetting('setting-show-scale', 'showScale', false, enabled => enabled ? scaleControl.addTo(map) : scaleControl.remove());
bindFlagSetting('setting-show-add-button', 'showAddButton', true, enabled => {
	document.getElementById('fab-primary').hidden = !enabled;
});
bindFlagSetting('setting-remember-view', 'rememberView', false, enabled => {
	rememberView = enabled;
	if (enabled) saveView(map.getCenter(), map.getZoom());
});
bindFlagSetting('setting-haptics', 'haptics', true, enabled => {
	hapticsEnabled = enabled;
});
if (!navigator.vibrate) document.getElementById('setting-haptics-row').hidden = true;

initMapLanguageSetting(document.getElementById('setting-map-language'));
initDataSettings({
	tab: document.getElementById('settings-tab-data'),
	usage: document.getElementById('setting-storage-usage'),
	resetButton: document.getElementById('setting-reset'),
	clearButton: document.getElementById('setting-clear-data'),
});

coverageStyleSelect.value = coverageStyle;
coverageStyleSelect.addEventListener('change', () => {
	coverageStyle = coverageStyleSelect.value;
	writeStored('coverageStyle', coverageStyle);
	coverageTool.refreshLayer();
});

applyFiltersBtn.addEventListener('click', () => {
	applyFilters();
	if (closeFiltersOnApplyCheckbox.checked) closeFilters();
});

clearFiltersBtn.addEventListener('click', clearFilters);

restoreFiltersBtn.hidden = !filtersFromLink;

restoreFiltersBtn.addEventListener('click', async () => {
	filtersFromLink = false;
	restoreFiltersBtn.hidden = true;
	applyFilterSettings(loadSavedFilters());

	const savedRegion = readStored('regionSelected');
	const region = regionToggle && (savedRegion === 'all' || savedRegion === 'pl') ? savedRegion : window.MAP_CONFIG.defaultRegion;

	if (region === state.region) applyFilters();
	else await setRegion(region);
});

regionToggle?.addEventListener('click', async () => {
	const targetRegion = state.region === 'all' ? 'pl' : 'all';

	if (targetRegion === 'all' && !nodeDownload.has('all') && !readStored('regionWarningAcknowledged')) {
		if (!await regionWarning.confirm('all')) return;

		writeStored('regionWarningAcknowledged', '1');
	}

	void setRegion(targetRegion);
});

basemapToggle.addEventListener('click', () => {
	const willShow = basemapMenu.hidden;
	basemapMenu.hidden = !basemapMenu.hidden;
	if (willShow) positionDropdown(basemapMenu, basemapToggle, { fullWidthOnMobile: false });
});

initLanguageMenu();

document.addEventListener('click', e => {
	if (!filterMenu.hidden && !filterMenu.contains(e.target) && !filterToggle.contains(e.target)) closeFilters();
	if (!basemapMenu.hidden && !basemapMenu.contains(e.target) && !basemapToggle.contains(e.target)) basemapMenu.hidden = true;
});

window.addEventListener('resize', () => {
	if (!filterMenu.hidden) positionDropdown(filterMenu);
	if (!basemapMenu.hidden) positionDropdown(basemapMenu, basemapToggle, { fullWidthOnMobile: false });
});

map.on('moveend', syncUrlParams);
map.on('moveend', () => {
	if (rememberView) saveView(map.getCenter(), map.getZoom());
});

updateRegionToggleUI();

loadRegion(state.region).then(loaded => {
	applyFilters({ silent: true });

	if (sharedFilters) showToast(t('filters:sharedApplied'), { status: 'info' });

	if (urlParams.node) {
		const node = state.nodes.find(n => n.public_key === urlParams.node);
		if (node) showNode(node);
		else if (loaded) showToast(t(state.region === 'all' ? 'map:linkedNodeRemoved' : 'map:linkedNodeNotInPoland'), { status: 'warning' });
	}

	const preview = parsePreviewNodes(urlParams.nodes, urlParams.profile);
	if (preview) {
		previewKeys = new Set(preview.keys);
		runFilterPass();

		const nodes = state.filteredNodes;
		if (nodes.length) {
			const message = preview.owner
				? t('map:previewProfileNodes', { owner: escapeHtml(preview.owner), count: nodes.length })
				: t('map:previewNodes', { count: nodes.length });
			showNodesHighlight(nodes, message, () => {
				previewKeys = null;
				clearHighlight();
				applyFilters();
			});
		} else {
			previewKeys = null;
			runFilterPass();
		}
	}

	const measure = parseMeasure(urlParams.measure);
	if (measure.length) measureTool.loadFromUrlPoints(measure);

	const terrain = parseTerrain(urlParams.terrain);
	if (terrain) terrainTool.loadFromUrlState(terrain);

	const coverage = parseCoverage(urlParams.coverage);
	if (coverage) coverageTool.loadFromUrlState(coverage);
});
