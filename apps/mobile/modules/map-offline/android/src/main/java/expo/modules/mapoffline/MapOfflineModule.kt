package expo.modules.mapoffline

import android.net.Uri
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import org.maplibre.android.module.http.HttpRequestUtil
import org.maplibre.android.offline.OfflineManager
import org.maplibre.reactnative.modules.TransformRequestInterceptor

// What offline downloads need and the React Native binding of MapLibre does not offer.
class MapOfflineModule : Module() {
	private val dispatcher = Dispatcher()

	// The binding's own client (request headers and rewrites included), with a dispatcher whose limit can be changed.
	private val client by lazy {
		OkHttpClient.Builder()
			.addInterceptor(TransformRequestInterceptor.INSTANCE)
			.dispatcher(dispatcher)
			.build()
	}

	override fun definition() = ModuleDefinition {
		Name("MapOffline")

		// Must follow the first TransformRequestManager call, which installs the binding's client; the main queue keeps that order.
		AsyncFunction("setParallelRequests") { perHost: Int ->
			dispatcher.maxRequestsPerHost = perHost
			HttpRequestUtil.setOkHttpClient(client)
		}.runOnQueue(Queues.MAIN)

		// The stored tiles by address: [{ template, saved, bytes }].
		AsyncFunction("cacheUsage") {
			val context = requireNotNull(appContext.reactContext) { "No React context." }
			val uri = Uri.parse("content://${context.packageName}${MapCacheUsageProvider.AUTHORITY_SUFFIX}")
			val result = requireNotNull(context.contentResolver.call(uri, MapCacheUsageProvider.METHOD_USAGE, null, null)) { "No answer about the map cache." }
			result.getString(MapCacheUsageProvider.ERROR)?.let { error(it) }

			val templates = requireNotNull(result.getStringArray(MapCacheUsageProvider.TEMPLATES))
			val saved = requireNotNull(result.getBooleanArray(MapCacheUsageProvider.SAVED))
			val bytes = requireNotNull(result.getLongArray(MapCacheUsageProvider.BYTES))
			templates.indices.map { mapOf("template" to templates[it], "saved" to saved[it], "bytes" to bytes[it].toDouble()) }
		}

		// Puts a document into the map's database. A download uses what is already there instead of requesting it.
		AsyncFunction("putResource") { url: String, body: String, maxAgeSeconds: Int ->
			val context = requireNotNull(appContext.reactContext) { "No React context." }
			val now = System.currentTimeMillis() / 1000
			OfflineManager.getInstance(context).putResourceWithUrl(url, body.toByteArray(Charsets.UTF_8), now, now + maxAgeSeconds, null, false)
		}.runOnQueue(Queues.MAIN)
	}
}
