package expo.modules.systembars

import android.graphics.Color
import android.os.Build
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

	override fun definition() = ModuleDefinition {
		Name("SystemBars")

		// The module may be created with the activity already in the foreground, so neither event alone covers it.
		OnCreate {
			reactContext?.addExtraWindowEventListener(this@SystemBarsModule)
			styleActivityWindow()
		}
		OnDestroy { reactContext?.removeExtraWindowEventListener(this@SystemBarsModule) }
		OnActivityEntersForeground { styleActivityWindow() }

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
