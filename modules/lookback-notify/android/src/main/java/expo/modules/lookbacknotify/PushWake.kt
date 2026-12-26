package expo.modules.lookbacknotify

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import expo.modules.notifications.service.delegates.FirebaseMessagingDelegate
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * A push that wakes a closed Lettersplus to pick a friend's message up never ends in silence. The app gets WAIT_MS to start, open the message and show it (it then calls
 * `pushHandled`); if it couldn't (it didn't start, no network, it stopped half way), a plain "Sam sent you a message" stands in, which the real one takes the place of.
 */
object PushWake {
  /** Android gives a push 20 s in all. */
  private const val WAIT_MS = 12_000L
  private const val PREFS = "lookback.push"
  private const val PEOPLE = "people"
  const val PLAIN = "Open it in Chatter"
  @Volatile private var waiting: CountDownLatch? = null

  fun handle(context: Context, message: RemoteMessage, start: () -> Unit) {
    if (message.data["kind"] != "chat-mail") return start()
    val done = CountDownLatch(1)
    waiting = done
    val started = try { start(); true } catch (e: Exception) { false }
    if (started && done.await(WAIT_MS, TimeUnit.MILLISECONDS)) return
    message.data["sender"]?.let { plain(context, it) }
  }

  fun handled() { waiting?.countDown() }

  /** Who may be announced without the app's help: your friends by the name you know them by, never anyone blocked or muted. */
  fun keepPeople(context: Context, json: String) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PEOPLE, json).apply()

  private fun plain(context: Context, sender: String) {
    val people = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PEOPLE, null) ?: return
    val name = try { JSONObject(people).optString(sender.lowercase()) } catch (e: Exception) { "" }
    if (name.isEmpty()) return
    val tag = "chat-${sender.lowercase()}"
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    // Something from them is up already: it says enough.
    if (manager.activeNotifications.any { it.tag == tag }) return
    val res = context.resources
    val icon = res.getIdentifier("notification_icon", "drawable", context.packageName).takeIf { it != 0 } ?: context.applicationInfo.icon
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("yearbook:///person/" + Uri.encode(sender.lowercase()))).setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val notice = NotificationCompat.Builder(context, "messages")
      .setSmallIcon(icon)
      .setContentTitle("$name sent you a message")
      .setContentText(PLAIN)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(context, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      .addExtras(android.os.Bundle().apply { putStringArrayList(LookBackNotifyModule.EXTRA_LINES, arrayListOf(PLAIN)) })
    try { manager.notify(tag, LookBackNotifyModule.ID_CONVERSATION, notice.build()) } catch (e: SecurityException) { /* Not allowed. */ }
  }

  /** Developer panel: the same push as a friend's, from Sam, in a while, so the app can be closed first. */
  fun rehearse(context: Context, seconds: Int, what: String, sender: String) {
    val intent = Intent(context, RehearsedPush::class.java).putExtra("what", what).putExtra("sender", sender)
    val pending = PendingIntent.getBroadcast(context, 7103, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
      .setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + seconds * 1000L, pending)
    // Really closed: OnePlus keeps an app that was swiped away.
    Handler(Looper.getMainLooper()).postDelayed({ Process.killProcess(Process.myPid()) }, 3000)
  }
}

/** Every push comes in here first (it takes the place of expo-notifications' own service, which it is one of). */
class PushService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) =
    PushWake.handle(applicationContext, remoteMessage) { super.onMessageReceived(remoteMessage) }
}

/** Not exported: only the Developer panel's own alarm reaches it. */
class RehearsedPush : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    val app = context.applicationContext
    val message = RemoteMessage.Builder("rehearsal").setData(mapOf(
      "kind" to "chat-mail", "sender" to (intent.getStringExtra("sender") ?: ""), "rehearse" to (intent.getStringExtra("what") ?: ""),
    )).build()
    thread {
      try { PushWake.handle(app, message) { FirebaseMessagingDelegate(app).onMessageReceived(message) } } finally { pending.finish() }
    }
  }
}
