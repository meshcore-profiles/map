package expo.modules.systembars

import android.content.ContentResolver
import android.database.ContentObserver
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Window
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.interfaces.ExtraWindowEventListener
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Collections
import java.util.WeakHashMap

private const val SCALE_CHANGED = "onAnimationScaleChanged"

private fun ContentResolver.animationScale(): Float {
	if (Settings.Global.getFloat(this, Settings.Global.TRANSITION_ANIMATION_SCALE, 1f) == 0f) return 0f
	return Settings.Global.getFloat(this, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
}

private fun Window.controller() = WindowInsetsControllerCompat(this, decorView)

// Light icons and no backing of the system's under the bar: every dialog window would add its own.
@Suppress("DEPRECATION")
private fun Window.styleNavigationBar() {
	if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) isNavigationBarContrastEnforced = false
	else navigationBarColor = Color.TRANSPARENT
	controller().isAppearanceLightNavigationBars = false
}

// Not the transient behavior: a bar swiped back over the content reports no insets, so nothing can move out of its way.
private fun Window.setNavigationBarHidden(hidden: Boolean) {
	controller().apply {
		systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
		if (hidden) hide(WindowInsetsCompat.Type.navigationBars()) else show(WindowInsetsCompat.Type.navigationBars())
	}
}

class SystemBarsModule : Module(), ExtraWindowEventListener {
	private val extraWindows: MutableSet<Window> = Collections.newSetFromMap(WeakHashMap())
	private val reactContext get() = appContext.reactContext as? ReactApplicationContext
	private val activityWindow get() = appContext.currentActivity?.window
	private var observedResolver: ContentResolver? = null
	private val scaleObserver = object : ContentObserver(Handler(Looper.getMainLooper())) {
		override fun onChange(selfChange: Boolean) {
			val resolver = observedResolver ?: return
			sendEvent(SCALE_CHANGED, mapOf("scale" to resolver.animationScale()))
		}
	}

	private fun stopObservingScale() {
		observedResolver?.unregisterContentObserver(scaleObserver)
		observedResolver = null
	}

	override fun definition() = ModuleDefinition {
		Name("SystemBars")

		// The module may be created with the activity already in the foreground, so neither event alone covers it.
		OnCreate {
			reactContext?.addExtraWindowEventListener(this@SystemBarsModule)
			styleActivityWindow()
		}
		OnDestroy {
			stopObservingScale()
			reactContext?.removeExtraWindowEventListener(this@SystemBarsModule)
		}
		OnActivityEntersForeground { styleActivityWindow() }

		Function("getAnimationScale") { reactContext?.contentResolver?.animationScale() ?: 1f }
		Events(SCALE_CHANGED)
		OnStartObserving {
			val resolver = reactContext?.contentResolver ?: return@OnStartObserving
			observedResolver = resolver
			resolver.registerContentObserver(Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE), false, scaleObserver)
			resolver.registerContentObserver(Settings.Global.getUriFor(Settings.Global.TRANSITION_ANIMATION_SCALE), false, scaleObserver)
		}
		OnStopObserving { stopObservingScale() }

		// React Native lays out the shade after Android has computed the map SurfaceView's transparent region.
		AsyncFunction("refreshMapOverlay") {
			activityWindow?.decorView?.requestLayout()
		}.runOnQueue(Queues.MAIN)

		AsyncFunction("setNavigationBarHidden") { hidden: Boolean ->
			activityWindow?.setNavigationBarHidden(hidden)
			extraWindows.forEach { it.setNavigationBarHidden(hidden) }
		}.runOnQueue(Queues.MAIN)
	}

	private fun styleActivityWindow() {
		val activity = appContext.currentActivity ?: return
		activity.runOnUiThread { activity.window.styleNavigationBar() }
	}

	// React Native has just copied the activity's bars onto the new window and may have made both transient.
	override fun onExtraWindowCreate(window: Window) {
		extraWindows.add(window)
		window.styleNavigationBar()

		val activity = activityWindow ?: return
		val visible = ViewCompat.getRootWindowInsets(activity.decorView)?.isVisible(WindowInsetsCompat.Type.navigationBars()) ?: true
		activity.controller().systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
		window.setNavigationBarHidden(!visible)
	}

	override fun onExtraWindowDestroy(window: Window) {
		extraWindows.remove(window)
	}
}
