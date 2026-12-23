import { ScaleControl } from 'maplibre-gl';
import * as ntools from './node-utils.js';
import { CLUSTERING_ZOOM, collectFilteredNodes as collectFilteredNodesCore, countByType, createDefaultFilters } from '/core/nodes.js';
import { pointFromCoords, pointFromNode } from '/core/points.js';
import { buildCameraParams, buildSearchQuery, parseCamera, parseCoverage, parseMeasure, parsePreviewNodes, parseRoute, parseSearch, parseTerrain, parseView } from '/core/links.js';
import { readStored, readStoredJson, writeStored } from './storage.js';
import { t } from './i18n.js';
import { initApiKeySettings } from './api-keys.js';
import { initAppearanceSettings } from './appearance.js';
import { initModal } from './modal.js';
import { initMeshCoreMapBanner, initPlayBanner } from './app-banner.js';
import { initTouchHints } from './touch-hints.js';
import { initDataSettings } from './settings-data.js';
import { initSettingsTabs } from './settings-tabs.js';
import { initMapLanguageSetting, initPotatoModeSetting, potatoMode, readFlag, readSavedView, saveView, writeFlag } from './preferences.js';
import { initNodeDeletionDialog } from './node-deletion.js';
import { initRadioFilters } from './radio-filters.js';
import { loadRadioFilters } from '/core/radio-filter-utils.js';
import { buildFilterParams, parseSharedFilters } from '/core/filter-share.js';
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
import { createMap } from './create-map.js';
import { fitPoints, getCenter, getZoom, moveTo, onBackgroundClick, showPlace } from './map-view.js';
import { createOverlays } from './overlays.js';
import { initBasemapManager } from './basemap-manager.js';
import { showToast, updateToast, showActionToast, dismissToast } from './toast.js';
import { apiUrl, initNodeDownload } from './node-download.js';
import { initMapCompass } from './map-compass.js';
import { createControl } from './map-controls.js';
import { createNodeLayer } from './node-layer.js';
import { initNodeView } from './node-view.js';
import { initNodeActions } from './node-actions.js';
import { initMapMenu } from './map-menu.js';
import { createSearchPin } from './search-pin.js';
import { initSearch } from './search.js';
import { initLanguageMenu } from './language-menu.js';
import { positionDropdown } from './dropdown-position.js';

const urlParams = Object.fromEntries(new URLSearchParams(location.search));
let rememberView = readFlag('rememberView', false);
const linkedView = parseView(urlParams);
// A link with a position wins; otherwise the map returns to where it was left.
const savedView = rememberView ? readSavedView() : null;
const startView = Number.isFinite(linkedView?.zoom) ? linkedView : savedView;

const map = createMap({ view: startView ?? window.MAP_CONFIG.defaultView });
const overlays = createOverlays(map);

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
const coverageStyleSelect = document.getElementById('setting-coverage-style');
if (window.MAP_CONFIG.features?.appBanner) initMeshCoreMapBanner();
initPlayBanner();
initTouchHints();
const settingsTabs = initSettingsTabs(document.getElementById('settings-tabs'));
const compassButton = document.getElementById('map-compass');
map.addControl(createControl(compassButton), 'bottom-left');
initMapCompass({ map, button: compassButton });
const basemapManager = initBasemapManager({
	map,
	toggle: basemapToggle,
	menu: basemapMenu,
	startZoom: startView?.zoom,
	startCamera: parseCamera(urlParams),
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
	if (e.target.closest('button, a, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="date"], .node-results li, #basemap-menu li, #stats-repeater-list li, .modal-overlay')) vibrate();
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

const clusterLabel = count => t('map:nodes.cluster', { count });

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
		showToast(t('map:nodes.noneInPeriod'), { status: 'info' });
		return;
	}

	focusedNodes = nodes;
	refreshMap();
	fitPoints(map, nodes.map(({ lat, lon }) => ({ lat, lng: lon })), { maxZoom: 15 });

	message ??= t('map:nodes.highlighted', { count: nodes.length });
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
	settingsModal.toggle.classList.add('active');
	changelogModal.open();
});
const measureTool = initMeasureTool({ map, overlays, setPicker, escapeHtml, getNodes: () => state.nodes, showToast, onChange: () => syncUrlParams() });
const routeTool = initRouteTool({ map, overlays, getNodes: () => state.nodes, escapeHtml, showToast, onChange: () => syncUrlParams() });
const terrainTool = initTerrainTool({ map, overlays, setPicker, getNodes: () => state.nodes, showToast });
const COVERAGE_STYLES = ['tiles', 'lines'];
const savedCoverageStyle = readStored('coverageStyle');
let coverageStyle = COVERAGE_STYLES.includes(savedCoverageStyle) ? savedCoverageStyle : 'tiles';
const coverageTool = initCoverageTool({ map, overlays, setPicker, getNodes: () => state.nodes, showToast, getLayerStyle: () => coverageStyle, getPresets });

const closableTools = [settingsModal, legendPanelUi, statsModal, changelogModal, measureTool, routeTool, terrainTool, coverageTool];
const closeOtherTools = tool => {
	for (const other of closableTools) if (other !== tool) other.close();
};
for (const tool of closableTools) tool.toggle.addEventListener('click', () => closeOtherTools(tool));
// Registered after the loop above, which has just closed the legend: its button stays lit while its changelog is open.
changelogModal.toggle.addEventListener('click', () => legendPanelUi.toggle.classList.add('active'));

document.getElementById('settings-close-btn').addEventListener('click', () => settingsModal.close());
document.getElementById('legend-close-btn').addEventListener('click', () => legendPanelUi.close());
document.getElementById('stats-close-btn').addEventListener('click', () => statsModal.close());
document.getElementById('changelog-close-btn').addEventListener('click', () => changelogModal.dismiss());

const buildViewQuery = ({ withFilters }) => {
	const center = getCenter(map);
	const query = new URLSearchParams({
		lat: center.lat.toFixed(4),
		lon: center.lng.toFixed(4),
		zoom: getZoom(map),
		...buildCameraParams(basemapManager.getCamera()),
	});

	if (withFilters) {
		for (const [key, value] of buildFilterParams(state, { includeRegion: Boolean(regionToggle) })) query.set(key, value);
	}

	return query.toString().replaceAll('%2C', ',');
};

let openedNode = null;
// The address follows what came last: an opened node or a text typed into the search.
let nodeCameLast = false;

const nodeLayer = createNodeLayer({ map, overlays, clusterLabel, animate: !potatoMode });
basemapManager.onView(view => nodeLayer.setMasts(view === 'terrain'));

const nodeView = initNodeView({
	map,
	nodeLayer,
	onChange: onNodeChange,
});

nodeLayer.onNodeClick(node => {
	vibrate();
	if (activePicker?.onNode) activePicker.onNode(node);
	else nodeView.show(node);
});

onBackgroundClick(map, ({ lngLat }) => activePicker?.onMap?.(lngLat.wrap()));

function refreshMap() {
	nodeLayer.setNodes(focusedNodes ?? state.filteredNodes, state.clusteringZoom);
}

const searchPin = createSearchPin(map);

const mapMenu = initMapMenu({
	map,
	getPoint: ({ lngLat, originalEvent: { clientX, clientY } }) => {
		// The event of a long press has no target.
		const target = document.elementFromPoint(clientX, clientY);
		const node = nodeLayer.nodeAt(target);

		return node ? pointFromNode(node) : searchPin.pointAt(target) ?? pointFromCoords(lngLat.wrap());
	},
	actions: {
		coverage: {
			run: point => {
				closeOtherTools(coverageTool);
				coverageTool.openAt(point);
			},
		},
		profileFrom: {
			run: point => {
				closeOtherTools(terrainTool);
				terrainTool.startAt(point);
			},
		},
		profileTo: {
			isShown: terrainTool.hasStart,
			run: point => {
				closeOtherTools(terrainTool);
				terrainTool.endAt(point);
			},
		},
		removePin: { isShown: searchPin.isPin, run: searchPin.remove },
	},
});

const search = initSearch({
	linkedQuery: parseSearch(urlParams.q),
	onQueryChange: () => {
		if (search.getQuery()) nodeCameLast = false;
		syncUrlParams();
	},
	getNodes: () => state.filteredNodes,
	getNear: () => ({ ...getCenter(map), zoom: getZoom(map) }),
	onSelect: node => showNode(node),
	onSelectPlace: place => {
		search.clear();
		nodeView.close();
		searchPin.show(place, mapMenu.open);
		showPlace(map, place);
	},
});

function syncUrlParams() {
	const searchQuery = buildSearchQuery(search.getQuery());
	if (openedNode && (nodeCameLast || !searchQuery)) return history.replaceState({}, '', getShareUrl(openedNode));
	// The address also carries the route or measurement on the map, so copying it shares them.
	const toolQuery = measureTool.getLinkQuery() || routeTool.getLinkQuery();
	history.replaceState({}, '', `${location.pathname}?${[buildViewQuery({ withFilters: filtersFromLink }), toolQuery, searchQuery].filter(Boolean).join('&')}`);
}

// node: null once it is closed.
function onNodeChange(node) {
	openedNode = node;
	nodeCameLast = node !== null;
	search.setOpenNode(node);
	syncUrlParams();
}

function showNode(node) {
	if (focusedNodes) {
		clearHighlight();
		if (highlightToast) dismissToast(highlightToast);
	}

	moveTo(map, { lat: node.lat, lng: node.lon, zoom: 19 }, { animate: false });

	search.clear();
	nodeView.show(node, { center: true });
}

const updateRegionToggleUI = () => {
	if (!regionToggle) return;

	const showingAll = state.region === 'all';
	regionToggle.classList.toggle('active', showingAll);
	const regionToggleTitle = showingAll ? t('map:region.showPolandOnlyTooltip') : t('map:region.showAllTooltip');
	regionToggle.title = regionToggleTitle;
	regionToggle.setAttribute('aria-label', regionToggleTitle);
	regionToggleLabel.textContent = showingAll ? t('map:region.allNodes') : t('map:region.polandOnly');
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
		<span class="pointer-help" title="${t('map:counts.totalTooltip')}"><span class="stats-total-label">${t('map:counts.totalLabel')} </span><b>${nodes.length}</b></span>&nbsp;|
		<svg class="icon icon-filled pointer-help"><title>${t('map:counts.clientsTooltip')}</title><use href="/icons/node-types.svg#client-plain"></use></svg><b>${clients}</b>&nbsp;|
		<svg class="icon icon-filled pointer-help"><title>${t('map:counts.repeatersTooltip')}</title><use href="/icons/node-types.svg#repeater-plain"></use></svg><b>${repeaters}</b>&nbsp;|
		<svg class="icon icon-filled pointer-help"><title>${t('map:counts.roomServersTooltip')}</title><use href="/icons/node-types.svg#room-server-plain"></use></svg><b>${roomServers}</b>`;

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
	filtersSummary.textContent = t('filters:summary', { count: total, matching: numberFormat.format(matching), total: numberFormat.format(total) });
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
	search.refresh();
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
		? updateToast(filterToast, t('filters:update.pending'), { duration: 0, status: 'loading' })
		: showToast(t('filters:update.pending'), { duration: 0, status: 'loading' });

	requestAnimationFrame(() => requestAnimationFrame(() => {
		try {
			runFilterPass();
			updateToast(filterToast, t('filters:update.done'), { status: 'success' });
		} catch (err) {
			console.error('Failed to update data:', err);
			updateToast(filterToast, t('filters:update.failed'), { status: 'error' });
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
	void copyText(`${location.origin}${location.pathname}?${buildViewQuery({ withFilters: true })}`, showToast, t('filters:share.copied'));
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

const scaleControl = new ScaleControl({ unit: 'metric' });

const toggleScale = enabled => {
	if (enabled === map.hasControl(scaleControl)) return;

	if (enabled) map.addControl(scaleControl, 'bottom-left');
	else map.removeControl(scaleControl);
};

const bindFlagSetting = (id, key, fallback, onChange) => {
	const input = document.getElementById(id);
	input.checked = readFlag(key, fallback);
	onChange(input.checked);
	input.addEventListener('change', () => {
		writeFlag(key, input.checked);
		onChange(input.checked);
	});
};

bindFlagSetting('setting-show-scale', 'showScale', false, toggleScale);
bindFlagSetting('setting-show-node-names', 'showNodeNames', true, nodeLayer.setNames);
bindFlagSetting('setting-show-add-button', 'showAddButton', true, enabled => {
	document.getElementById('fab-primary').hidden = !enabled;
});
bindFlagSetting('setting-remember-view', 'rememberView', false, enabled => {
	rememberView = enabled;
	if (enabled) saveView(getCenter(map), getZoom(map));
});
bindFlagSetting('setting-haptics', 'haptics', true, enabled => {
	hapticsEnabled = enabled;
});
if (!navigator.vibrate) document.getElementById('setting-haptics-row').hidden = true;

initAppearanceSettings(document.querySelectorAll('[data-appearance]'));
initMapLanguageSetting(document.getElementById('setting-map-language'));
initPotatoModeSetting(document.getElementById('setting-potato-mode'));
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
	if (rememberView) saveView(getCenter(map), getZoom(map));
});

updateRegionToggleUI();

loadRegion(state.region).then(loaded => {
	applyFilters({ silent: true });

	if (sharedFilters) showToast(t('filters:share.applied'), { status: 'info' });

	if (urlParams.node) {
		const node = state.nodes.find(n => n.public_key === urlParams.node);
		if (node) showNode(node);
		else if (loaded) showToast(t(state.region === 'all' ? 'map:nodes.linkedRemoved' : 'map:nodes.linkedNotInPoland'), { status: 'warning' });
	}

	const preview = parsePreviewNodes(urlParams.nodes, urlParams.profile);
	if (preview) {
		previewKeys = new Set(preview.keys);
		runFilterPass();

		const nodes = state.filteredNodes;
		if (nodes.length) {
			const message = preview.owner
				? t('map:nodes.previewProfile', { owner: escapeHtml(preview.owner), count: nodes.length })
				: t('map:nodes.preview', { count: nodes.length });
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

	const route = parseRoute(urlParams.route);
	if (route) routeTool.loadFromUrl(route);

	const measure = parseMeasure(urlParams.measure);
	if (measure.length) measureTool.loadFromUrlPoints(measure);

	const terrain = parseTerrain(urlParams.terrain);
	if (terrain) terrainTool.loadFromUrlState(terrain);

	const coverage = parseCoverage(urlParams.coverage);
	if (coverage) coverageTool.loadFromUrlState(coverage);

	search.runLinkedQuery();
});
