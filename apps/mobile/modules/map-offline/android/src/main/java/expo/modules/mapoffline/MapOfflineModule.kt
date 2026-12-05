package expo.modules.mapoffline

import android.net.Uri
import android.view.View
import android.view.ViewGroup
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import org.maplibre.android.maps.MapView
import org.maplibre.android.module.http.HttpRequestUtil
import org.maplibre.android.offline.OfflineManager
import org.maplibre.reactnative.modules.TransformRequestInterceptor

// What offline downloads and the terms of the tile providers need and the React Native binding of MapLibre does not offer.
class MapOfflineModule : Module() {
	private val dispatcher = Dispatcher()

	// The binding's own client (request headers and rewrites included), with a dispatcher whose limit can be changed.
	private val client by lazy {
		OkHttpClient.Builder()
			.addInterceptor(TransformRequestInterceptor.INSTANCE)
			.dispatcher(dispatcher)
			.build()
	}

	private fun mapViews(view: View): List<MapView> = when (view) {
		is MapView -> listOf(view)
		is ViewGroup -> (0 until view.childCount).flatMap { mapViews(view.getChildAt(it)) }
		else -> emptyList()
	}

	override fun definition() = ModuleDefinition {
		Name("MapOffline")

		// Must follow the first TransformRequestManager call, which installs the binding's client; the main queue keeps that order.
		AsyncFunction("setParallelRequests") { perHost: Int ->
			dispatcher.maxRequestsPerHost = perHost
			HttpRequestUtil.setOkHttpClient(client)
		}.runOnQueue(Queues.MAIN)

		// By default the map also requests tiles of lower zoom levels ahead of the ones in view, which the tile policy of OpenStreetMap forbids.
		AsyncFunction("disablePrefetch") {
			val activity = requireNotNull(appContext.currentActivity) { "No activity." }
			mapViews(activity.window.decorView).forEach { view -> view.getMapAsync { map -> map.setPrefetchZoomDelta(0) } }
		}.runOnQueue(Queues.MAIN)

		// The stored tiles by address: [{ template, saved, bytes }]. Reading the database takes a while, so it stays off the queue the Expo modules share.
		AsyncFunction("cacheUsage") {
			val context = requireNotNull(appContext.reactContext) { "No React context." }
			val uri = Uri.parse("content://${context.packageName}${MapCacheUsageProvider.AUTHORITY_SUFFIX}")
			val result = requireNotNull(context.contentResolver.call(uri, MapCacheUsageProvider.METHOD_USAGE, null, null)) { "No answer about the map cache." }
			result.getString(MapCacheUsageProvider.ERROR)?.let { error(it) }

			val templates = requireNotNull(result.getStringArray(MapCacheUsageProvider.TEMPLATES))
			val saved = requireNotNull(result.getBooleanArray(MapCacheUsageProvider.SAVED))
			val bytes = requireNotNull(result.getLongArray(MapCacheUsageProvider.BYTES))
			templates.indices.map { mapOf("template" to templates[it], "saved" to saved[it], "bytes" to bytes[it].toDouble()) }
		}.runOnQueue(appContext.backgroundCoroutineScope)

		// Puts a document into the map's database. A download uses what is already there instead of requesting it.
		AsyncFunction("putResource") { url: String, body: String, maxAgeSeconds: Int ->
			val context = requireNotNull(appContext.reactContext) { "No React context." }
			val now = System.currentTimeMillis() / 1000
			OfflineManager.getInstance(context).putResourceWithUrl(url, body.toByteArray(Charsets.UTF_8), now, now + maxAgeSeconds, null, false)
		}.runOnQueue(Queues.MAIN)
	}
}
