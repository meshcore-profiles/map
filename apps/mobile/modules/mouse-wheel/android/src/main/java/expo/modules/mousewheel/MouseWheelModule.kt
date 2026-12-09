package expo.modules.mousewheel

import android.view.InputDevice
import android.view.MotionEvent
import android.view.View
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val EVENT = "onWheel"

// The wheel of a mouse, which emulators and Android devices with a mouse send as scroll events. Native views get them first; what none of them takes
// (the map takes none) arrives here and goes to JS in pixels of the window, with the notches turned so that a positive value means rolling the wheel up.
class MouseWheelModule : Module() {
	private val listener = View.OnGenericMotionListener { _, event ->
		if (event.action != MotionEvent.ACTION_SCROLL || !event.isFromSource(InputDevice.SOURCE_CLASS_POINTER)) return@OnGenericMotionListener false

		val notches = event.getAxisValue(MotionEvent.AXIS_VSCROLL)
		if (notches == 0f) return@OnGenericMotionListener false

		sendEvent(EVENT, mapOf("x" to event.x, "y" to event.y, "notches" to notches))
		true
	}

	private fun attach(listener: View.OnGenericMotionListener?) {
		val activity = appContext.currentActivity ?: return
		activity.runOnUiThread { activity.window.decorView.setOnGenericMotionListener(listener) }
	}

	override fun definition() = ModuleDefinition {
		Name("MouseWheel")
		Events(EVENT)
		OnStartObserving { attach(listener) }
		OnStopObserving { attach(null) }
		OnDestroy { attach(null) }
	}
}
