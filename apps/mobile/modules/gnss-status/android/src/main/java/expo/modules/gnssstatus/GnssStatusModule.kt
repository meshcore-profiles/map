package expo.modules.gnssstatus

import android.content.Context
import android.location.GnssStatus
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val EVENT = "onChange"
private const val INTERVAL_MS = 1000L
// A GPS position older than this no longer counts as a current fix.
private const val FIX_MAX_AGE_MS = 10_000L

private val SYSTEMS = mapOf(
	GnssStatus.CONSTELLATION_GPS to "GPS",
	GnssStatus.CONSTELLATION_GLONASS to "GLONASS",
	GnssStatus.CONSTELLATION_GALILEO to "Galileo",
	GnssStatus.CONSTELLATION_BEIDOU to "BeiDou",
	GnssStatus.CONSTELLATION_QZSS to "QZSS",
	GnssStatus.CONSTELLATION_SBAS to "SBAS",
	GnssStatus.CONSTELLATION_IRNSS to "NavIC"
)

// What the satellite receiver sees, which the location library does not tell. It listens only while JS does, and keeps nothing.
class GnssStatusModule : Module() {
	private var lastFixAt: Long? = null
	private var listening = false

	private val manager: LocationManager?
		get() = appContext.reactContext?.getSystemService(Context.LOCATION_SERVICE) as? LocationManager

	// The satellites are reported only while something asks the GPS for positions; the positions themselves are not read.
	private val positions = object : LocationListener {
		override fun onLocationChanged(location: Location) {
			lastFixAt = SystemClock.elapsedRealtime()
		}

		override fun onProviderEnabled(provider: String) = Unit

		override fun onProviderDisabled(provider: String) {
			lastFixAt = null
		}

		@Deprecated("Called below Android 11")
		override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
	}

	private val satellites = object : GnssStatus.Callback() {
		override fun onSatelliteStatusChanged(status: GnssStatus) {
			val used = (0 until status.satelliteCount).filter { status.usedInFix(it) }
			val systems = used.groupingBy { SYSTEMS[status.getConstellationType(it)] ?: "?" }.eachCount()
			val signal = if (used.isEmpty()) null else used.map { status.getCn0DbHz(it).toDouble() }.average()
			val fix = lastFixAt?.let { SystemClock.elapsedRealtime() - it < FIX_MAX_AGE_MS } ?: false

			sendEvent(EVENT, mapOf("visible" to status.satelliteCount, "used" to used.size, "systems" to systems, "signal" to signal, "gpsFix" to fix))
		}
	}

	private fun start() {
		val location = manager ?: return
		if (listening || !location.allProviders.contains(LocationManager.GPS_PROVIDER)) return

		try {
			location.requestLocationUpdates(LocationManager.GPS_PROVIDER, INTERVAL_MS, 0f, positions, Looper.getMainLooper())
			location.registerGnssStatusCallback(satellites, Handler(Looper.getMainLooper()))
			listening = true
		} catch (error: SecurityException) {
			location.removeUpdates(positions)
			Log.w("GnssStatus", "No permission for the precise location.", error)
		}
	}

	private fun stop() {
		if (!listening) return

		manager?.let {
			it.unregisterGnssStatusCallback(satellites)
			it.removeUpdates(positions)
		}
		lastFixAt = null
		listening = false
	}

	override fun definition() = ModuleDefinition {
		Name("GnssStatus")
		Events(EVENT)
		OnStartObserving { start() }
		OnStopObserving { stop() }
		OnDestroy { stop() }
	}
}
