import { OfflineManager, TransformRequestManager } from '@maplibre/maplibre-react-native';
import { OPENFREEMAP_STYLE_URL, OPENFREEMAP_TILEJSON_URL } from '@meshcore-map/core/basemap-config';
import { isTileJson, OFFLINE_DOWNLOAD, tileVersionRewrite } from '@meshcore-map/core/offline-areas';
import MapOffline from '../../modules/map-offline';
import { deleteFile, readJson, writeJson } from '../storage/files';
import { fetchMapDocument } from './basemapStyle';

// Areas are MapLibre offline packs. All of them share one "pin": the style and tile addresses they were saved with, which the app also shows the map
// with, so what was downloaded is what gets drawn, with or without a connection.
const PIN_FILE = 'offline-pin.json';
const REWRITE_ID = 'openfreemap-tile-version';
// What MapLibre allows by default.
const BROWSING_PARALLEL_REQUESTS = 20;
// How long the native map treats the stored documents as fresh; it uses them offline long after that.
const DOCUMENT_MAX_AGE_S = 3600;

export const canDownloadAreas = MapOffline !== null;

export const readPin = async () => {
	const pin = await readJson(PIN_FILE);

	return pin?.style && isTileJson(pin.tileJson) ? pin : null;
};

const createPin = async () => {
	const [style, tileJson] = await Promise.all([fetchMapDocument(OPENFREEMAP_STYLE_URL), fetchMapDocument(OPENFREEMAP_TILEJSON_URL)]);
	if (!isTileJson(tileJson)) throw new Error('Unexpected TileJSON of OpenFreeMap.');

	return { style, tileJson, createdAt: Date.now() };
};

// Sends requests for the pinned tile version to the one served now. Without a connection nothing changes, and nothing needs to.
export const followCurrentTiles = async pin => {
	const rewrite = pin ? tileVersionRewrite(pin.tileJson, await fetchMapDocument(OPENFREEMAP_TILEJSON_URL)) : null;

	if (rewrite) TransformRequestManager.addUrlTransform({ id: REWRITE_ID, match: rewrite.find, ...rewrite });
	else TransformRequestManager.removeUrlTransform(REWRITE_ID);
};

export const dropPin = () => {
	deleteFile(PIN_FILE);
	TransformRequestManager.removeUrlTransform(REWRITE_ID);
};

export const limitRequests = async downloading => {
	await MapOffline?.setParallelRequests(downloading ? OFFLINE_DOWNLOAD.parallelRequests : BROWSING_PARALLEL_REQUESTS);
};

const describePack = async pack => {
	const status = await pack.status();
	const { name, createdAt, maxZoom } = pack.metadata;

	return { id: pack.id, name, createdAt, maxZoom, bounds: pack.bounds, bytes: status?.completedResourceSize ?? 0, percent: status?.percentage ?? 0, complete: status?.state === 'complete' };
};

export const listAreas = async () => {
	const areas = await Promise.all((await OfflineManager.getPacks()).map(describePack));

	return areas.sort((a, b) => b.createdAt - a.createdAt);
};

export const areaStatus = async id => (await OfflineManager.getPack(id)).status();

// Progress is read by polling areaStatus(), so only the errors are subscribed to.
const ignoreProgress = () => undefined;

// Starts downloading an area and returns { id, pin }. onError(message) reports failed requests; the native side retries them by itself.
export const createArea = async ({ name, bounds, maxZoom }, onError) => {
	const saved = await readPin();
	const pin = saved ?? await createPin();
	if (!saved) await writeJson(PIN_FILE, pin);

	await followCurrentTiles(pin).catch(err => console.warn('Current tile version unknown:', err.message));
	await MapOffline.putResource(OPENFREEMAP_STYLE_URL, JSON.stringify(pin.style), DOCUMENT_MAX_AGE_S);
	await MapOffline.putResource(OPENFREEMAP_TILEJSON_URL, JSON.stringify(pin.tileJson), DOCUMENT_MAX_AGE_S);
	await limitRequests(true);

	const pack = await OfflineManager.createPack(
		{ mapStyle: OPENFREEMAP_STYLE_URL, bounds, minZoom: 0, maxZoom, metadata: { name, createdAt: Date.now(), maxZoom } },
		ignoreProgress,
		(_, error) => onError(error.message)
	);

	return { id: pack.id, pin };
};

export const resumeArea = async (id, onError) => {
	// The app may have started without a connection, so the current tile version may still be unknown.
	await followCurrentTiles(await readPin()).catch(err => console.warn('Current tile version unknown:', err.message));
	await limitRequests(true);
	// Subscribing makes the native side watch the pack again, which a restart of the app ends.
	await OfflineManager.addListener(id, ignoreProgress, (_, error) => onError(error.message));
	await (await OfflineManager.getPack(id)).resume();
};

export const pauseArea = async id => {
	await (await OfflineManager.getPack(id)).pause();
	OfflineManager.removeListener(id);
};

export const deleteArea = async id => {
	OfflineManager.removeListener(id);
	await OfflineManager.deletePack(id);
};
