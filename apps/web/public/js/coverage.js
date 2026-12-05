/* global L */
import { t } from './i18n.js';
import { initModal } from './modal.js';
import { initNodeSuggestions } from './node-suggest.js';
import { copyText, createModalPicker, ensurePane, escapeHtml, formatDistance } from './pathtools.js';
import { readStoredJson, removeStored, writeStored } from './storage.js';
import { buildCoverageQuery } from '/core/links.js';
import { ELEVATION_PROVIDER, fetchElevationsChunked, requireFeature } from './elevation.js';
import { buildCoverageGrid, buildRayPoints, computeCoverage, coverageBounds, GRID_SHADES, gridAlpha, MAX_RANGE_M, parseCoverageForm, planCoverage, RESOLUTIONS, summarizeRanges } from '/core/coverage.js';
import { truncateKey } from './node-utils.js';
import { NODE_TYPE_ICON_NAMES, PALETTE } from '/core/colors.js';
import { describePoint, pointFromCoords, pointFromLink, pointFromNode, pointFromText } from '/core/points.js';
import { updateToast } from './toast.js';

const COLOR_OPTICAL = PALETTE.blue;
const COLOR_FRESNEL = PALETTE.green;
const COLOR_ORIGIN = PALETTE.amber;
const COLOR_BUDGET = PALETTE.textMuted;
const COLOR_BLOCKED = PALETTE.red;

const GRID_CELL_TARGET_M = 90;
const GRID_MAX_CELLS = 560;

const STORAGE_KEY = 'coverageToolState';

export const initCoverageTool = ({ map, setPicker, getNodes, showToast, getLayerStyle, getPresets }) => {
	const modal = initModal('coverage-toggle', 'coverage-overlay');
	const titleEl = document.getElementById('coverage-title');
	const closeBtn = document.getElementById('coverage-close-btn');
	const pointInput = document.getElementById('coverage-point-input');
	const pointIconEl = document.getElementById('coverage-point-icon');
	const pointIconUse = document.getElementById('coverage-point-icon-use');
	const pickBtn = document.getElementById('coverage-pick-btn');
	const presetSelect = document.getElementById('coverage-preset');
	const txHeightInput = document.getElementById('coverage-tx-height');
	const rxHeightInput = document.getElementById('coverage-rx-height');
	const freqInput = document.getElementById('coverage-freq');
	const resolutionSelect = document.getElementById('coverage-resolution');
	const marginInput = document.getElementById('coverage-terrain-margin');
	const erpInput = document.getElementById('coverage-erp');
	const sfInput = document.getElementById('coverage-sf');
	const bwInput = document.getElementById('coverage-bw');
	const estimateEl = document.getElementById('coverage-estimate');
	const computeBtn = document.getElementById('coverage-compute-btn');
	const shareBtn = document.getElementById('coverage-share-btn');
	const clearBtn = document.getElementById('coverage-clear-btn');
	const resultEl = document.getElementById('coverage-result');

	let origin = null;
	let coverageGroup = null;
	let lastRender = null;
	let legendControl = null;
	const picker = createModalPicker({ map, setPicker, modal });
	let presetEntries = [];
	let presetsLoaded = false;
	let populatingPromise = null;

	const applyPreset = entry => {
		freqInput.value = entry.params.freq;
		sfInput.value = entry.params.sf;
		if ([...bwInput.options].some(o => Number(o.value) === entry.params.bw)) bwInput.value = entry.params.bw;
	};

	// Reentrant: a second call while the first is in flight awaits the same population instead of duplicating the <option> elements
	const populatePresets = () => {
		if (presetsLoaded) return Promise.resolve();
		if (populatingPromise) return populatingPromise;

		populatingPromise = getPresets()
			.then(entries => {
				presetEntries = entries.filter(entry => entry.params?.freq);
				presetEntries.forEach((entry, i) => {
					const option = document.createElement('option');
					option.value = String(i);
					option.textContent = `${entry.name} · ${entry.params.freq} MHz · SF${entry.params.sf} · BW${entry.params.bw}`;
					presetSelect.appendChild(option);
				});

				const defaultIndex = presetEntries.findIndex(entry => entry.name === window.MAP_CONFIG.defaultRadio);
				if (defaultIndex !== -1 && !presetSelect.value) {
					presetSelect.value = String(defaultIndex);
					// Only when nothing else (saved state, shared link) already filled the fields in first.
					if (!freqInput.value) applyPreset(presetEntries[defaultIndex]);
				}

				presetsLoaded = true;
			})
			.catch(err => {
				console.error('Failed to load radio presets:', err);
				presetSelect.disabled = true;
			})
			.finally(() => {
				populatingPromise = null;
			});

		return populatingPromise;
	};

	const isAvailable = () => requireFeature('coverage', showToast);

	new MutationObserver(() => {
		if (!modal.overlay.hidden) {
			if (!isAvailable()) {
				modal.close();
				return;
			}

			titleEl.textContent = t('coverage:titleWithSource', { source: ELEVATION_PROVIDER.label });
			populatePresets();
		}
	}).observe(modal.overlay, { attributes: true, attributeFilter: ['hidden'] });

	const ensureCoverageLayer = () => {
		if (coverageGroup) return coverageGroup;
		ensurePane(map, 'coveragePane', 640);
		coverageGroup = L.layerGroup().addTo(map);
		return coverageGroup;
	};

	const removeLayer = () => {
		if (coverageGroup) {
			map.removeLayer(coverageGroup);
			coverageGroup = null;
		}
		if (legendControl) {
			map.removeControl(legendControl);
			legendControl = null;
		}
	};

	// Rebuilt on every render: the ERP circle item depends on the current linkBudgetRangeM vs MAX_RANGE_M
	const ensureLegend = (showBudget, tiles) => {
		if (!legendControl) {
			legendControl = L.control({ position: 'bottomleft' });
			legendControl.onAdd = () => {
				const div = L.DomUtil.create('div', 'coverage-legend');
				L.DomEvent.disableClickPropagation(div);
				return div;
			};
			legendControl.addTo(map);
		}

		legendControl.getContainer().innerHTML = `
			${tiles ? `
				<div class="coverage-legend-item"><span class="coverage-legend-swatch coverage-legend-gradient"></span>${t('coverage:legendChance')}</div>
			` : `
				<div class="coverage-legend-item"><span class="coverage-legend-swatch coverage-legend-optical"></span>${t('coverage:criterion.optical')}</div>
				<div class="coverage-legend-item"><span class="coverage-legend-swatch coverage-legend-fresnel"></span>${t('coverage:criterion.fresnel')}</div>
			`}
			${showBudget ? `<div class="coverage-legend-item"><span class="coverage-legend-swatch coverage-legend-budget"></span>${t('coverage:criterion.linkBudget')}</div>` : ''}
		`;
	};

	const updateShareButton = () => {
		shareBtn.hidden = !origin || resultEl.hidden;
	};

	const saveState = () => {
		if (!origin) {
			removeStored(STORAGE_KEY);
			return;
		}

		writeStored(STORAGE_KEY, JSON.stringify({
			origin,
			txHeight: txHeightInput.value,
			rxHeight: rxHeightInput.value,
			freq: freqInput.value,
			resolution: resolutionSelect.value,
			terrainMargin: marginInput.value,
			erp: erpInput.value,
			sf: sfInput.value,
			bw: bwInput.value,
		}));
	};

	const updatePointIcon = type => {
		const iconName = NODE_TYPE_ICON_NAMES[type];
		pointIconEl.hidden = !iconName;
		if (iconName) pointIconUse.setAttribute('href', `/icons/node-types.svg#${iconName}-plain`);
	};

	const applyOrigin = point => {
		origin = { lat: point.lat, lng: point.lng, label: point.label || null, type: point.type ?? null, key: point.key || null };
		const { freq, sf, bw } = point.radio ?? {};
		if (freq) freqInput.value = freq;
		if (sf) sfInput.value = sf;
		if (bw) bwInput.value = bw;
		updatePointIcon(point.type);
		updateShareButton();
		saveState();
	};

	const formatPointLabel = point => point.label && point.key ? `${point.label} (${truncateKey(point.key, 6)})` : describePoint(point);

	const setOriginFromPick = point => {
		applyOrigin(point);
		pointInput.value = formatPointLabel(point);
	};

	pickBtn.addEventListener('click', () => picker.toggle(pickBtn, {
		onMap: latlng => setOriginFromPick(pointFromCoords(latlng)),
		onNode: node => setOriginFromPick(pointFromNode(node)),
	}));

	const syncFromInput = () => {
		const point = pointFromText(pointInput.value, getNodes());
		if (point) applyOrigin(point);
	};

	// Resolved when the field is committed, not per keystroke: the first digits of a coordinate would match some node by its key and take over its radio settings.
	pointInput.addEventListener('change', () => {
		syncFromInput();
		if (origin?.label) pointInput.value = formatPointLabel(origin);
	});

	initNodeSuggestions({ input: pointInput, getNodes, onSelect: node => setOriginFromPick(pointFromNode(node)) });

	const readForm = () => ({
		txHeight: txHeightInput.value,
		rxHeight: rxHeightInput.value,
		margin: marginInput.value,
		erp: erpInput.value,
		freq: freqInput.value,
		sf: sfInput.value,
		bw: bwInput.value,
		resolution: resolutionSelect.value,
	});

	const updateEstimate = () => {
		estimateEl.textContent = t('coverage:estimate', { count: planCoverage(readForm()).totalPoints });
	};

	[resolutionSelect, freqInput, erpInput, sfInput, bwInput].forEach(el => el.addEventListener('change', updateEstimate));
	updateEstimate();

	[txHeightInput, rxHeightInput, freqInput, marginInput, erpInput, sfInput, bwInput].forEach(el => el.addEventListener('change', saveState));
	resolutionSelect.addEventListener('change', saveState);

	presetSelect.addEventListener('change', () => {
		const entry = presetEntries[Number(presetSelect.value)];
		if (!entry) return;

		applyPreset(entry);
		updateEstimate();
		saveState();
	});

	[freqInput, sfInput, bwInput].forEach(el => el.addEventListener('change', () => {
		presetSelect.value = '';
	}));

	// One pixel per cell; the overlay is drawn with pixelated scaling so every cell shows as a square.
	const buildGridImage = (rayResults, capM, linkBudgetRangeM) => {
		const { cells, items } = buildCoverageGrid({ rayResults, capM, linkBudgetRangeM, cellTargetM: GRID_CELL_TARGET_M, maxCells: GRID_MAX_CELLS });

		const canvas = document.createElement('canvas');
		canvas.width = cells;
		canvas.height = cells;
		const ctx = canvas.getContext('2d');

		for (const { px, py, level } of items) {
			ctx.globalAlpha = gridAlpha(level);
			ctx.fillStyle = GRID_SHADES[level];
			ctx.fillRect(px, py, 1, 1);
		}

		return canvas.toDataURL();
	};

	const drawTiles = (group, { origin: center, rayResults, linkBudgetRangeM }, searchCapM) => {
		const { north, south, west, east } = coverageBounds(center, searchCapM);
		const gridBounds = L.latLngBounds([south, west], [north, east]);

		L.imageOverlay(buildGridImage(rayResults, searchCapM, linkBudgetRangeM), gridBounds, {
			pane: 'coveragePane',
			interactive: false,
			className: 'coverage-grid',
		}).addTo(group);
	};

	const drawLines = (group, { rayResults }, searchCapM) => {
		const opticalPoints = rayResults.map(r => r.opticalPoint);
		const fresnelPoints = rayResults.map(r => r.fresnelPoint);

		L.polygon(opticalPoints.map(p => [p.lat, p.lng]), {
			pane: 'coveragePane',
			color: COLOR_OPTICAL,
			weight: 1.5,
			dashArray: '6 6',
			fillOpacity: 0.04,
		}).bindTooltip(t('coverage:criterion.optical')).addTo(group);

		L.polygon(fresnelPoints.map(p => [p.lat, p.lng]), {
			pane: 'coveragePane',
			color: COLOR_FRESNEL,
			weight: 2,
			fillOpacity: 0.22,
		}).bindTooltip(t('coverage:criterion.fresnel')).addTo(group);

		for (const r of rayResults) {
			const clear = r.opticalRange >= searchCapM - 1;
			const color = clear ? COLOR_FRESNEL : COLOR_BLOCKED;

			L.circleMarker([r.fresnelPoint.lat, r.fresnelPoint.lng], {
				pane: 'coveragePane',
				radius: 3,
				color,
				weight: 1,
				fillColor: color,
				fillOpacity: 0.9,
			}).bindTooltip(t(clear ? 'coverage:ray.tooltipClear' : 'coverage:ray.tooltip', {
				bearing: Math.round(r.bearingDeg),
				optical: formatDistance(r.opticalRange),
				fresnel: formatDistance(r.fresnelRange),
			})).addTo(group);
		}
	};

	// result: { origin, rayResults, linkBudgetRangeM }, with the origin it was computed for.
	const renderLayer = (result, fit = true) => {
		lastRender = result;
		const { origin: center, rayResults, linkBudgetRangeM } = result;

		const group = ensureCoverageLayer();
		group.clearLayers();

		const searchCapM = Math.min(MAX_RANGE_M, linkBudgetRangeM);
		const tiles = getLayerStyle() === 'tiles';
		(tiles ? drawTiles : drawLines)(group, result, searchCapM);

		const budgetLimits = linkBudgetRangeM < MAX_RANGE_M;
		if (budgetLimits) {
			L.circle([center.lat, center.lng], {
				pane: 'coveragePane',
				radius: linkBudgetRangeM,
				color: COLOR_BUDGET,
				weight: 1.5,
				dashArray: '2 6',
				fill: false,
			}).bindTooltip(t('coverage:linkBudgetRange', { range: formatDistance(linkBudgetRangeM) })).addTo(group);
		}

		L.circleMarker([center.lat, center.lng], {
			pane: 'coveragePane',
			radius: 7,
			color: COLOR_ORIGIN,
			weight: 3,
			fillColor: COLOR_ORIGIN,
			fillOpacity: 0.9,
		}).bindTooltip(center.label ? escapeHtml(center.label) : t('coverage:originFallback')).addTo(group);

		ensureLegend(budgetLimits, tiles);
		if (fit) {
			const bounds = L.latLngBounds(rayResults.map(r => [r.opticalPoint.lat, r.opticalPoint.lng]));
			bounds.extend([center.lat, center.lng]);
			map.fitBounds(bounds, { padding: [60, 60] });
		}
	};

	const refreshLayer = () => {
		if (lastRender) renderLayer(lastRender, false);
	};

	const renderSummary = (opticalRanges, fresnelRanges, linkBudgetRangeM) => {
		const searchCapM = Math.min(MAX_RANGE_M, linkBudgetRangeM);

		const group = (label, kind, { max, avg, min, clear, count }) => `
			<div class="coverage-result-group">
				<div class="coverage-result-group-title coverage-result-group-title-${kind}">${label}</div>
				<div class="tool-stats">
					<div class="tool-stat">
						<span class="tool-stat-label">${t('coverage:result.maxRange')}</span>
						<span class="tool-stat-value">${formatDistance(max)}</span>
					</div>
					<div class="tool-stat">
						<span class="tool-stat-label">${t('coverage:result.avgRange')}</span>
						<span class="tool-stat-value">${formatDistance(avg)}</span>
					</div>
					<div class="tool-stat">
						<span class="tool-stat-label">${t('coverage:result.minRange')}</span>
						<span class="tool-stat-value">${formatDistance(min)}</span>
					</div>
					<div class="tool-stat">
						<span class="tool-stat-label">${t('coverage:result.clearDirections')}</span>
						<span class="tool-stat-value">${clear}/${count}</span>
					</div>
				</div>
			</div>
		`;

		resultEl.innerHTML = `
			<p class="setting-desc tool-modal-desc">${t('coverage:linkBudgetRange', { range: formatDistance(linkBudgetRangeM) })}</p>
			<div class="coverage-result-summary">
				${group(t('coverage:criterion.optical'), 'optical', summarizeRanges(opticalRanges, searchCapM))}
				${group(t('coverage:criterion.fresnel'), 'fresnel', summarizeRanges(fresnelRanges, searchCapM))}
			</div>
		`;
		resultEl.hidden = false;
	};

	computeBtn.addEventListener('click', async () => {
		if (!origin) {
			showToast(t('coverage:errors.selectPoint'), { status: 'warning' });
			return;
		}

		if (!isAvailable()) return;

		const form = readForm();
		const { freqMHz, txHeight, rxHeight, margin } = parseCoverageForm(form);
		if (!freqMHz || freqMHz <= 0) {
			showToast(t('coverage:errors.invalidFrequency'), { status: 'warning' });
			return;
		}

		const { linkBudgetRangeM, searchRangeM, bearings, samplesPerRay } = planCoverage(form);

		// The form can change while the elevations load; the result belongs to what was asked for.
		const point = origin;
		computeBtn.disabled = true;
		const loadingToast = showToast(t('common:elevation.loading'), { duration: 0, status: 'loading' });

		try {
			const allPoints = [point, ...buildRayPoints(point, bearings, samplesPerRay, searchRangeM)];
			const elevations = await fetchElevationsChunked(allPoints, (current, total) => {
				if (total > 1) updateToast(loadingToast, t('coverage:elevationProgress', { current, total }), { duration: 0, status: 'loading' });
			});

			if (point !== origin) {
				loadingToast.remove();
				return;
			}

			const rayResults = computeCoverage({ origin: point, elevations, bearings, samplesPerRay, searchRangeM, txHeight, rxHeight, freqMHz, margin, linkBudgetRangeM });
			const opticalRanges = rayResults.map(r => r.opticalRange);
			const fresnelRanges = rayResults.map(r => r.fresnelRange);

			renderLayer({ origin: point, rayResults, linkBudgetRangeM });
			renderSummary(opticalRanges, fresnelRanges, linkBudgetRangeM);
			updateShareButton();

			loadingToast.remove();
		} catch (err) {
			console.error('Failed to compute coverage:', err);
			loadingToast.remove();
			showToast(t('common:elevation.failed'), { status: 'error' });
		} finally {
			computeBtn.disabled = false;
		}
	});

	const reset = () => {
		picker.stop();
		origin = null;
		pointInput.value = '';
		updatePointIcon(null);
		removeLayer();
		lastRender = null;
		resultEl.hidden = true;
		resultEl.innerHTML = '';
		removeStored(STORAGE_KEY);
		updateShareButton();
	};

	clearBtn.addEventListener('click', reset);

	const closeAndSave = () => {
		picker.stop();
		saveState();
		modal.close();
	};

	closeBtn.addEventListener('click', closeAndSave);

	shareBtn.addEventListener('click', () => {
		if (!origin) return;

		void copyText(`${location.origin}${location.pathname}?${buildCoverageQuery(origin, readForm())}`, showToast);
	});

	const restoreState = () => {
		const saved = readStoredJson(STORAGE_KEY);
		if (!saved?.origin) return;

		setOriginFromPick(saved.origin);
		if (saved.txHeight) txHeightInput.value = saved.txHeight;
		if (saved.rxHeight) rxHeightInput.value = saved.rxHeight;
		if (saved.freq) freqInput.value = saved.freq;
		if (saved.resolution) resolutionSelect.value = saved.resolution;
		if (saved.terrainMargin) marginInput.value = saved.terrainMargin;
		if (saved.erp) erpInput.value = saved.erp;
		if (saved.sf) sfInput.value = saved.sf;
		if (saved.bw) bwInput.value = saved.bw;
		updateEstimate();
	};

	restoreState();
	updateShareButton();

	const loadFromUrlState = ({ origin: { lat, lng }, form }) => {
		setOriginFromPick(pointFromLink({ lat, lng }, getNodes()));
		const fields = { txHeight: txHeightInput, rxHeight: rxHeightInput, freq: freqInput, margin: marginInput, erp: erpInput, sf: sfInput, bw: bwInput };
		for (const [name, input] of Object.entries(fields)) {
			if (name in form) input.value = form[name];
		}
		if (Object.hasOwn(RESOLUTIONS, form.resolution ?? '')) resolutionSelect.value = form.resolution;
		updateEstimate();
		saveState();
		modal.open();
		map.setView([lat, lng], 12);
	};

	return { ...modal, close: closeAndSave, loadFromUrlState, refreshLayer };
};
