package expo.modules.lookbacknotify

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.LocusIdCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import io.github.expo.modules.v2.react.currentActivity

/**
 * The notifications expo-notifications can't draw on Android:
 * - a friend's message or memory: their portrait, a title that says what came ("Sam sent you a message"), new lines
 *   added under the earlier ones while it's still in the tray, tied to their conversation shortcut, opening a link;
 * - a download with a real progress bar that updates in place (ongoing while it runs).
 * Channels are made by expo-notifications (src/notifications/scheduler.ts); this only posts to them.
 */
@ExpoModule("LookBackNotify")
class LookBackNotifyModule : Module() {
  private val manager: NotificationManagerCompat get() = NotificationManagerCompat.from(androidContext)

  private fun smallIcon(): Int {
    val ctx = androidContext
    val id = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (id != 0) id else ctx.applicationInfo.icon
  }

  private fun accent(): Int? {
    val ctx = androidContext
    val id = ctx.resources.getIdentifier("notification_icon_color", "color", ctx.packageName)
    return if (id != 0) ctx.getColor(id) else null
  }

  private fun opener(url: String, code: Int): PendingIntent {
    val ctx = androidContext
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(ctx, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** A round picture: the portrait cut to a circle, or the name's first letter in gilt on walnut. */
  private fun avatar(base64: String?, name: String): Bitmap {
    val size = 192
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    val picture = base64?.let {
      try {
        val bytes = Base64.decode(it.substringAfter("base64,"), Base64.DEFAULT)
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
      } catch (e: Exception) {
        null
      }
    }
    if (picture != null) {
      canvas.drawOval(RectF(0f, 0f, size.toFloat(), size.toFloat()), paint)
      paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
      canvas.drawBitmap(picture, Rect(0, 0, picture.width, picture.height), Rect(0, 0, size, size), paint)
      paint.xfermode = null
      picture.recycle()
    } else {
      paint.color = 0xFF4A3424.toInt()
      canvas.drawOval(RectF(0f, 0f, size.toFloat(), size.toFloat()), paint)
      paint.color = 0xFFE2C27A.toInt()
      paint.textSize = size * 0.5f
      paint.typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
      paint.textAlign = Paint.Align.CENTER
      val letter = name.trim().take(1).uppercase().ifEmpty { "♥" }
      val y = size / 2f - (paint.descent() + paint.ascent()) / 2f
      canvas.drawText(letter, size / 2f, y, paint)
    }
    return out
  }

  /**
   * A friend's message or memory. `tag` keeps one notification per friend and kind: a new line is added under the ones
   * already showing (kept in the notification's extras). Drawn the way this phone draws X's and LinkedIn's: the title
   * says what came ("Sam sent you a message", "… 3 messages"), their portrait on the right, every line when expanded.
   * (MessagingStyle was tried: OnePlus shows only "Sam" as the title, drops the kind, and prefixes each line "Sam:".)
   * It is still tied to the friend's long-lived conversation shortcut, so Android files it as a conversation.
   */
  @JS
  fun conversation(tag: String, channel: String, title: String, name: String, text: String, portrait: String?, url: String, friend: String): Boolean {
    if (!manager.areNotificationsEnabled()) return false
    val ctx = androidContext
    val picture = avatar(portrait, name)
    val icon = IconCompat.createWithBitmap(picture)
    val them = Person.Builder().setName(name).setKey(friend).setIcon(icon).build()
    val shortcut = try {
      val info = ShortcutInfoCompat.Builder(ctx, "friend-$friend")
        .setShortLabel(name)
        .setLongLived(true)
        .setPerson(them)
        .setIcon(icon)
        .setLocusId(LocusIdCompat("friend-$friend"))
        .setIntent(Intent(Intent.ACTION_VIEW, Uri.parse("yearbook:///person/" + Uri.encode(friend))).setPackage(ctx.packageName))
        .build()
      ShortcutManagerCompat.pushDynamicShortcut(ctx, info)
      info
    } catch (e: Exception) {
      null
    }
    val isMessage = url.contains("/person/")
    // What's already showing for this friend, so a run of messages reads as one notification.
    // Love letters news isn't counted: the newest says it all.
    val news = tag.startsWith("couple-")
    val earlier = if (news) listOf() else (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).activeNotifications
      .firstOrNull { it.tag == tag && it.id == ID_CONVERSATION }
      ?.notification?.extras?.getStringArrayList(EXTRA_LINES)?.filter { it != PushWake.PLAIN } ?: listOf()
    val lines = ArrayList((earlier + text).takeLast(MAX_LINES))
    val count = earlier.size + 1
    val heading = when {
      count <= 1 -> title
      isMessage -> "$name sent you $count messages"
      else -> "$name gave you $count memories"
    }
    val style = NotificationCompat.InboxStyle().setBigContentTitle(heading)
    lines.forEach { style.addLine(it) }
    val builder = NotificationCompat.Builder(ctx, channel)
      .setSmallIcon(smallIcon())
      .setLargeIcon(picture)
      .setContentTitle(heading)
      .setContentText(text)
      .setStyle(if (lines.size > 1) style else NotificationCompat.BigTextStyle().setBigContentTitle(heading).bigText(text))
      .setNumber(count)
      .addPerson(them)
      .setCategory(if (isMessage) NotificationCompat.CATEGORY_MESSAGE else NotificationCompat.CATEGORY_SOCIAL)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setShowWhen(true)
      .setContentIntent(opener(url, tag.hashCode()))
      .addExtras(android.os.Bundle().apply { putStringArrayList(EXTRA_LINES, ArrayList(earlier + text)) })
    if (shortcut != null) builder.setShortcutInfo(shortcut)
    accent()?.let { builder.setColor(it) }
    return try {
      manager.notify(tag, ID_CONVERSATION, builder.build())
      true
    } catch (e: SecurityException) {
      false
    }
  }

  /**
   * A download: `percent` 0–100 (or -1 while it can't say), `ongoing` while it runs (it can't be swiped away). Updates
   * replace it in place without a sound.
   */
  @JS
  fun progress(tag: String, channel: String, title: String, text: String, percent: Double, ongoing: Boolean, url: String) {
    if (!manager.areNotificationsEnabled()) return
    val ctx = androidContext
    val builder = NotificationCompat.Builder(ctx, channel)
      .setSmallIcon(if (ongoing) android.R.drawable.stat_sys_download else smallIcon())
      .setContentTitle(title)
      .setContentText(text)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setOngoing(ongoing)
      .setAutoCancel(!ongoing)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setContentIntent(opener(url, tag.hashCode()))
    accent()?.let { builder.setColor(it) }
    if (ongoing) builder.setProgress(100, percent.toInt().coerceIn(0, 100), percent < 0)
    try {
      manager.notify(tag, ID_PROGRESS, builder.build())
    } catch (e: SecurityException) {
      // Notifications not allowed: the You row still shows the %.
    }
  }

  /**
   * The launch screen Android draws next time, before the app runs: the theme `Splash.<name>` (plugins/withPaperSplash.js),
   * or the app's usual one when there is none by that name. Android remembers it. Android 12 and later.
   */
  @JS
  fun splash(name: String): Boolean {
    if (Build.VERSION.SDK_INT < 31) return false
    val ctx = androidContext
    val activity = currentActivity ?: return false
    val theme = ctx.resources.getIdentifier("Splash.$name", "style", ctx.packageName)
    activity.runOnUiThread { activity.splashScreen.setSplashScreenTheme(theme) }
    return true
  }

  /** The app has dealt with the push that woke it (PushWake). */
  @JS
  fun pushHandled() = PushWake.handled()

  /** Friends who may be announced if the app can't start: `{ id: name }`. */
  @JS
  fun keepPeople(json: String) = PushWake.keepPeople(androidContext, json)

  /** Developer panel only. */
  @JS
  fun rehearsePush(seconds: Double, what: String, sender: String) = PushWake.rehearse(androidContext, seconds.toInt(), what, sender)

  /** Takes a conversation or a download away. */
  @JS
  fun cancel(tag: String) {
    manager.cancel(tag, ID_CONVERSATION)
    manager.cancel(tag, ID_PROGRESS)
  }

  companion object {
    internal const val ID_CONVERSATION = 7101
    private const val ID_PROGRESS = 7102
    internal const val EXTRA_LINES = "lookback.lines"
    private const val MAX_LINES = 6
  }
}
