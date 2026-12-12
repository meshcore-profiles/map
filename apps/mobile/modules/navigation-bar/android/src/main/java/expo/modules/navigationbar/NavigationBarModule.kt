package expo.modules.navigationbar

import android.content.Context
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import java.util.WeakHashMap

// Hiders mounted per window, by its root view: the bar comes back when the last one of a window is gone.
private val hiders = WeakHashMap<View, Int>()

@Suppress("DEPRECATION")
private const val LEGACY_FLAGS = View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY

// Applied through the view, not the activity: every React Native Modal is a window of its own.
@Suppress("DEPRECATION")
private fun setHidden(root: View, hidden: Boolean) {
	if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
		val controller = root.windowInsetsController ?: return
		if (hidden) {
			controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
			controller.hide(WindowInsets.Type.navigationBars())
		} else {
			controller.show(WindowInsets.Type.navigationBars())
		}
	} else {
		root.systemUiVisibility = if (hidden) root.systemUiVisibility or LEGACY_FLAGS else root.systemUiVisibility and LEGACY_FLAGS.inv()
	}
}

class NavigationBarHiderView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
	private var root: View? = null

	override fun onAttachedToWindow() {
		super.onAttachedToWindow()
		val window = rootView
		root = window
		hiders[window] = (hiders[window] ?: 0) + 1
		// Posted: React Native copies the activity's bars onto a new modal right after showing it.
		window.post { if ((hiders[window] ?: 0) > 0) setHidden(window, true) }
	}

	override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
		super.onWindowFocusChanged(hasWindowFocus)
		if (hasWindowFocus) root?.let { setHidden(it, true) }
	}

	override fun onDetachedFromWindow() {
		root?.let {
			val left = (hiders[it] ?: 1) - 1
			hiders[it] = left
			if (left == 0) setHidden(it, false)
		}
		root = null
		super.onDetachedFromWindow()
	}
}

class NavigationBarModule : Module() {
	override fun definition() = ModuleDefinition {
		Name("NavigationBar")
		View(NavigationBarHiderView::class) {}
	}
}
