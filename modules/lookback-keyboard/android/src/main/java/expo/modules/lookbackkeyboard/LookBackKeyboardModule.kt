package expo.modules.lookbackkeyboard

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.core.view.ContentInfoCompat
import androidx.core.view.OnReceiveContentListener
import androidx.core.view.ViewCompat
import io.github.expo.modules.v2.Event
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.Record
import io.github.expo.modules.v2.react.androidContext
import io.github.expo.modules.v2.react.currentActivity
import java.io.File
import java.util.Collections
import java.util.UUID
import java.util.WeakHashMap
import java.util.concurrent.Executors

/** A picture the keyboard sent (a Gboard sticker or GIF), copied into the app's cache. */
@Record
internal data class KeyboardPicture(
  val uri: String,
  val mime: String,
  val width: Int,
  val height: Int,
  val bytes: Long,
)

/**
 * Lets a text box take pictures from the keyboard (Android's "rich content": Gboard's stickers, GIFs, Emoji Kitchen),
 * which React Native's TextInput doesn't. `acceptFocused()` marks the focused box as taking images; each picture the
 * keyboard commits is copied out of the keyboard's temporary URI into the cache and sent to JS as `onPicture`.
 */
@ExpoModule("LookBackKeyboard")
class LookBackKeyboardModule : Module() {
  /** Boxes already taking pictures (weakly held: a box that's gone is forgotten). */
  private val accepting: MutableSet<EditText> = Collections.newSetFromMap(WeakHashMap())
  private val copying = Executors.newSingleThreadExecutor { r -> Thread(r, "lookback-keyboard") }

  @Event(name = "onPicture")
  private val onPicture = event<KeyboardPicture>()

  /** The text box that has focus now takes pictures from the keyboard (once per box). */
  @JS
  fun acceptFocused() {
    val activity = currentActivity ?: return
    activity.runOnUiThread {
      val box = activity.currentFocus as? EditText ?: return@runOnUiThread
      if (!accepting.add(box)) return@runOnUiThread
      ViewCompat.setOnReceiveContentListener(box, MIME_TYPES, listener)
      // The keyboard asks what the box takes when it connects: connect again so it offers stickers and GIFs now.
      (activity.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).restartInput(box)
    }
  }

  private val listener = OnReceiveContentListener { _, payload ->
    val split = payload.partition { item -> item.uri != null }
    val pictures: ContentInfoCompat? = split.first
    if (pictures != null) {
      val clip = pictures.clip
      val mime = if (clip.description.mimeTypeCount > 0) clip.description.getMimeType(0) else "image/*"
      val uris = (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
      // The keyboard's grant lasts while the copy runs on our thread.
      copying.execute { uris.forEach { copy(it, mime) } }
    }
    // Text (a paste) goes on as usual.
    split.second
  }

  private fun copy(uri: Uri, given: String) {
    try {
      val resolver = androidContext.contentResolver
      val mime = resolver.getType(uri) ?: given
      if (!mime.startsWith("image/")) return
      val ext = when (mime) {
        "image/gif" -> "gif"
        "image/png" -> "png"
        "image/webp" -> "webp"
        "image/jpeg", "image/jpg" -> "jpg"
        else -> return
      }
      val dir = File(androidContext.cacheDir, "keyboard").apply { mkdirs() }
      val file = File(dir, "${UUID.randomUUID()}.$ext")
      var size = 0L
      resolver.openInputStream(uri)?.use { input ->
        file.outputStream().use { out ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            size += n
            if (size > MAX_BYTES) {
              out.close()
              file.delete()
              return
            }
            out.write(buffer, 0, n)
          }
        }
      } ?: return
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file.path, bounds)
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        file.delete()
        return
      }
      onPicture(KeyboardPicture(Uri.fromFile(file).toString(), mime, bounds.outWidth, bounds.outHeight, size))
    } catch (_: Throwable) {
    }
  }

  override fun onDestroy() {
    copying.shutdown()
  }

  companion object {
    private val MIME_TYPES = arrayOf("image/gif", "image/png", "image/webp", "image/jpeg")
    /** A sticker or GIF bigger than this isn't sent (it travels sealed through the mailbox). */
    private const val MAX_BYTES = 3L * 1024 * 1024
  }
}
