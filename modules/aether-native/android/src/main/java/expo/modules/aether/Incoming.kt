package expo.modules.aether

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import android.provider.CalendarContract.Events

/** What another app asked Aether to open: an .ics file, a new event or a day. */
object Incoming {
  private const val DONE = "expo.modules.aether.DONE"
  private const val EVENTS = "vnd.android.cursor.dir/event"
  private const val MAX_BYTES = 10 * 1024 * 1024

  fun concerns(intent: Intent?): Boolean = when {
    intent == null || intent.getBooleanExtra(DONE, false) -> false
    // Reopened from the list of recent apps: this was dealt with before.
    intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0 -> false
    intent.action == Intent.ACTION_INSERT || intent.action == Intent.ACTION_EDIT -> intent.type == EVENTS || intent.data?.host == CalendarContract.AUTHORITY
    intent.action == Intent.ACTION_VIEW -> intent.data?.scheme == ContentResolver.SCHEME_CONTENT
    intent.action == Intent.ACTION_SEND -> true
    else -> false
  }

  /** Each request is answered once. Everything in it is untrusted. */
  fun take(context: Context, intent: Intent?): Map<String, Any?>? {
    if (intent == null || !concerns(intent)) return null
    intent.putExtra(DONE, true)
    return try {
      when (intent.action) {
        Intent.ACTION_INSERT, Intent.ACTION_EDIT -> newEvent(intent)
        Intent.ACTION_SEND -> file(context, @Suppress("DEPRECATION") (intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri))
        else -> intent.data!!.let { uri ->
          if (uri.host == CalendarContract.AUTHORITY) day(uri) else file(context, uri)
        }
      }
    } catch (e: Exception) {
      mapOf("kind" to "failed")
    }
  }

  private fun newEvent(intent: Intent): Map<String, Any?> {
    fun text(name: String) = intent.getCharSequenceExtra(name)?.toString()?.take(20_000)
    fun time(name: String) = intent.getLongExtra(name, -1).takeIf { it > 0 }?.toDouble()
    return mapOf(
      "kind" to "event",
      "title" to text(Events.TITLE),
      "notes" to text(Events.DESCRIPTION),
      "location" to text(Events.EVENT_LOCATION),
      "begin" to time(CalendarContract.EXTRA_EVENT_BEGIN_TIME),
      "end" to time(CalendarContract.EXTRA_EVENT_END_TIME),
      "allDay" to intent.getBooleanExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, false),
      "rrule" to text(Events.RRULE),
    )
  }

  /** content://com.android.calendar/time/<ms>, which clocks and launchers use. */
  private fun day(uri: Uri): Map<String, Any?> {
    val ms = uri.pathSegments.takeIf { it.firstOrNull() == "time" }?.getOrNull(1)?.toLongOrNull()
    return mapOf("kind" to "day", "at" to (ms ?: System.currentTimeMillis()).toDouble())
  }

  private fun file(context: Context, uri: Uri?): Map<String, Any?> {
    // Only files that another app hands over, never a path into our own storage.
    require(uri?.scheme == ContentResolver.SCHEME_CONTENT && uri.authority?.startsWith(context.packageName) != true)
    val bytes = context.contentResolver.openInputStream(uri!!)!!.use { input ->
      val out = java.io.ByteArrayOutputStream()
      val buffer = ByteArray(16 * 1024)
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        out.write(buffer, 0, n)
        require(out.size() <= MAX_BYTES) { "The file is too large" }
      }
      out.toByteArray()
    }
    return mapOf("kind" to "ics", "text" to String(bytes, Charsets.UTF_8))
  }
}
