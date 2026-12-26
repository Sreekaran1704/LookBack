package expo.modules.lookbacknotify

import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate

/** The box the friend widget opens to write in, over the home screen (src/widget/WriteBackBox.tsx draws it). */
class WriteBackActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "WriteBack"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, true) {
      override fun getLaunchOptions(): Bundle = Bundle().apply { putString("friend", intent?.data?.host ?: "") }
    }

  /** Another friend's widget tapped while one box is still open. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    recreate()
  }
}
