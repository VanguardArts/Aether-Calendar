package expo.modules.aether

import android.content.ContentProviderOperation
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.provider.CalendarContract
import android.provider.CalendarContract.Attendees
import android.provider.CalendarContract.Calendars
import android.provider.CalendarContract.Events
import android.provider.CalendarContract.Instances
import android.provider.CalendarContract.Reminders
import java.util.UUID

data class Guest(val email: String, val name: String?)

/**
 * What to write. `reminders` and `guests` are null when they did not change,
 * so an edit never touches reminders or replies it knows nothing about.
 */
data class EventInput(
  val title: String,
  val notes: String?,
  val location: String?,
  val allDay: Boolean,
  val start: Long,
  val end: Long,
  val timeZone: String,
  val rrule: String?,
  val reminders: List<Int>?,
  val guests: List<Guest>?,
)

/** Reads and writes the calendars that Android apps share. */
class CalendarStore(context: Context) {
  private val resolver = context.contentResolver

  fun calendars(): List<Map<String, Any?>> = query(
    Calendars.CONTENT_URI,
    arrayOf(
      Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.CALENDAR_COLOR, Calendars.CALENDAR_ACCESS_LEVEL,
      Calendars.ACCOUNT_NAME, Calendars.ACCOUNT_TYPE, Calendars.IS_PRIMARY, Calendars.OWNER_ACCOUNT,
    ),
    "${Calendars.VISIBLE} = 1", null, null,
  ) { c ->
    mapOf(
      "id" to c.getString(0),
      "title" to (c.getString(1) ?: ""),
      "color" to hex(c.getInt(2)),
      "writable" to (c.getInt(3) >= Calendars.CAL_ACCESS_CONTRIBUTOR),
      "account" to c.getString(4),
      "local" to (c.getString(5) == CalendarContract.ACCOUNT_TYPE_LOCAL),
      "primary" to (c.getInt(6) == 1 || (c.getString(7) != null && c.getString(7) == c.getString(4))),
    )
  }

  /** Every occurrence that touches the range, including ones that began before it. */
  fun instances(from: Long, to: Long, text: String?): List<Map<String, Any?>> {
    val uri = Instances.CONTENT_URI.buildUpon().also {
      ContentUris.appendId(it, from)
      ContentUris.appendId(it, to)
    }.build()
    var where = "${Instances.VISIBLE} = 1 AND (${Instances.STATUS} IS NULL OR ${Instances.STATUS} != ${Events.STATUS_CANCELED})"
    var args: Array<String>? = null
    if (!text.isNullOrBlank()) {
      val like = "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
      where += " AND (" + listOf(Instances.TITLE, Instances.DESCRIPTION, Instances.EVENT_LOCATION)
        .joinToString(" OR ") { "$it LIKE ? ESCAPE '\\'" } + ")"
      args = arrayOf(like, like, like)
    }
    val rows = query(
      uri,
      arrayOf(
        Instances.EVENT_ID, Instances.BEGIN, Instances.END, Instances.TITLE, Instances.DESCRIPTION, Instances.EVENT_LOCATION,
        Instances.ALL_DAY, Instances.CALENDAR_ID, Instances.RRULE, Instances.RDATE, Instances.EVENT_TIMEZONE,
        Instances.ORIGINAL_ID, Instances.ORIGINAL_INSTANCE_TIME, Instances.EVENT_COLOR, Instances.CALENDAR_ACCESS_LEVEL,
        Instances.SELF_ATTENDEE_STATUS, Instances.ORGANIZER, Instances.OWNER_ACCOUNT,
      ),
      where, args, "${Instances.BEGIN} ASC",
    ) { c ->
      mutableMapOf<String, Any?>(
        "id" to c.getString(0),
        "begin" to c.getLong(1).toDouble(),
        "end" to c.getLong(2).toDouble(),
        "title" to c.getString(3),
        "notes" to c.getString(4),
        "location" to c.getString(5),
        "allDay" to (c.getInt(6) == 1),
        "calendarId" to c.getString(7),
        "rrule" to c.getString(8),
        "repeats" to (!c.getString(8).isNullOrEmpty() || !c.getString(9).isNullOrEmpty()),
        "timeZone" to c.getString(10),
        "originalId" to c.getString(11),
        "originalTime" to if (c.isNull(12)) null else c.getLong(12).toDouble(),
        "color" to if (c.isNull(13)) null else hex(c.getInt(13)),
        "writable" to (c.getInt(14) >= Calendars.CAL_ACCESS_CONTRIBUTOR),
        // Only for events that somebody else organizes.
        "reply" to if (c.getInt(15) == 0 || c.getString(16).equals(c.getString(17), ignoreCase = true)) null else status(c.getInt(15)),
        "canReply" to (c.getInt(14) >= Calendars.CAL_ACCESS_RESPOND),
      )
    }
    val reminders = reminders(rows.map { it["id"] as String }.distinct())
    rows.forEach { it["reminders"] = reminders[it["id"]] ?: emptyList<Int>() }
    return rows
  }

  /** The stored row itself: for a series, its first date and rule. */
  fun series(id: Long): Map<String, Any?>? = query(
    event(id),
    arrayOf(
      Events.DTSTART, Events.DTEND, Events.DURATION, Events.ALL_DAY, Events.EVENT_TIMEZONE, Events.RRULE, Events.CALENDAR_ID,
      Events.HAS_ATTENDEE_DATA,
    ),
    "${Events.DELETED} = 0", null, null,
  ) { c ->
    val start = c.getLong(0)
    mapOf(
      "start" to start.toDouble(),
      "end" to (if (c.isNull(1)) start + durationMs(c.getString(2)) else c.getLong(1)).toDouble(),
      "allDay" to (c.getInt(3) == 1),
      "timeZone" to c.getString(4),
      "rrule" to c.getString(5),
      "calendarId" to c.getString(6),
      "reminders" to (reminders(listOf(id.toString()))[id.toString()] ?: emptyList<Int>()),
      "guests" to guests(id),
    )
  }.firstOrNull()

  fun insert(calendarId: Long, e: EventInput): Long {
    val values = values(e).apply { put(Events.CALENDAR_ID, calendarId) }
    val id = ContentUris.parseId(resolver.insert(Events.CONTENT_URI, values) ?: error("The calendar did not accept the event"))
    writeExtras(id, e)
    return id
  }

  fun update(id: Long, e: EventInput) {
    check(resolver.update(event(id), values(e), null, null) == 1) { "Event not found" }
    writeExtras(id, e)
  }

  fun delete(id: Long) {
    val account = localAccount(id)
    if (account == null) {
      check(resolver.delete(event(id), null, null) == 1) { "Event not found" }
      return
    }
    // Nothing syncs a local calendar, so a normal delete would leave rows
    // marked as deleted behind for good.
    exceptions(id).forEach { resolver.delete(asOwner(event((it["id"] as String).toLong()), account), null, null) }
    check(resolver.delete(asOwner(event(id), account), null, null) == 1) { "Event not found" }
  }

  /** End a series earlier, leaving everything else as it is. */
  fun setRule(id: Long, rrule: String) {
    // The provider only accepts a rule together with its start and duration.
    val row = series(id) ?: error("Event not found")
    val start = (row["start"] as Double).toLong()
    val end = (row["end"] as Double).toLong()
    val values = ContentValues().apply {
      put(Events.DTSTART, start)
      putNull(Events.DTEND)
      put(Events.DURATION, duration(start, end, row["allDay"] as Boolean))
      put(Events.EVENT_TIMEZONE, row["timeZone"] as String?)
      put(Events.RRULE, rrule)
    }
    check(resolver.update(event(id), values, null, null) == 1) { "Event not found" }
  }

  /**
   * The provider matches exceptions to their series by sync id. Events in a
   * local calendar have none, and without one the rest of the series vanishes
   * as soon as one occurrence changes. Online accounts set it when they sync.
   */
  private fun prepareForExceptions(seriesId: Long) {
    val account = localAccount(seriesId) ?: return
    val syncId = query(event(seriesId), arrayOf(Events._SYNC_ID), null, null, null) { it.getString(0) }.firstOrNull()
    if (syncId != null) return
    val values = ContentValues().apply { put(Events._SYNC_ID, "aether-" + UUID.randomUUID()) }
    check(resolver.update(asOwner(event(seriesId), account), values, null, null) == 1) { "Event not found" }
  }

  /** The account name, if this event is in a calendar that only this phone has. */
  private fun localAccount(id: Long): String? =
    query(event(id), arrayOf(Events.ACCOUNT_TYPE, Events.ACCOUNT_NAME), null, null, null) { it.getString(0) to it.getString(1) }
      .firstOrNull()?.takeIf { it.first == CalendarContract.ACCOUNT_TYPE_LOCAL }?.second

  private fun asOwner(uri: Uri, account: String) = uri.buildUpon()
    .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
    .appendQueryParameter(Calendars.ACCOUNT_NAME, account)
    .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
    .build()

  /** Change one occurrence. Returns the id of the row that holds it. */
  fun saveException(seriesId: Long, instance: Long, e: EventInput): Long {
    prepareForExceptions(seriesId)
    val values = ContentValues().apply {
      put(Events.ORIGINAL_INSTANCE_TIME, instance)
      put(Events.TITLE, e.title)
      put(Events.DESCRIPTION, e.notes)
      put(Events.EVENT_LOCATION, e.location)
      put(Events.ALL_DAY, if (e.allDay) 1 else 0)
      put(Events.DTSTART, e.start)
      put(Events.DURATION, duration(e.start, e.end, e.allDay))
      put(Events.EVENT_TIMEZONE, if (e.allDay) "UTC" else e.timeZone)
    }
    val id = ContentUris.parseId(resolver.insert(exception(seriesId), values) ?: error("The calendar did not accept the change"))
    writeExtras(id, e)
    return id
  }

  /** Answer an invitation: for one occurrence, or for the whole event without `instance`. */
  fun respond(id: Long, instance: Long?, reply: String) {
    val status = when (reply) {
      "accepted" -> Attendees.ATTENDEE_STATUS_ACCEPTED
      "declined" -> Attendees.ATTENDEE_STATUS_DECLINED
      "tentative" -> Attendees.ATTENDEE_STATUS_TENTATIVE
      else -> error("Unknown answer")
    }
    if (instance != null) {
      prepareForExceptions(id)
      val values = ContentValues().apply {
        put(Events.ORIGINAL_INSTANCE_TIME, instance)
        put(Events.SELF_ATTENDEE_STATUS, status)
        put(Events.STATUS, Events.STATUS_CONFIRMED)
      }
      checkNotNull(resolver.insert(exception(id), values)) { "The calendar did not accept the answer" }
      return
    }
    val owner = query(event(id), arrayOf(Events.OWNER_ACCOUNT), null, null, null) { it.getString(0) }.firstOrNull()
    val own = guests(id).firstOrNull { (it["email"] as String?).equals(owner, ignoreCase = true) } ?: error("You are not among the guests")
    val values = ContentValues().apply {
      put(Attendees.EVENT_ID, id)
      put(Attendees.ATTENDEE_EMAIL, own["email"] as String)
      put(Attendees.ATTENDEE_STATUS, status)
    }
    val row = ContentUris.withAppendedId(Attendees.CONTENT_URI, (own["row"] as Double).toLong())
    check(resolver.update(row, values, null, null) == 1) { "The calendar did not accept the answer" }
  }

  fun cancelInstance(seriesId: Long, instance: Long) {
    prepareForExceptions(seriesId)
    val values = ContentValues().apply {
      put(Events.ORIGINAL_INSTANCE_TIME, instance)
      put(Events.STATUS, Events.STATUS_CANCELED)
    }
    checkNotNull(resolver.insert(exception(seriesId), values)) { "The calendar did not accept the change" }
  }

  /** Deleting the row of a changed occurrence would bring the original back. */
  fun cancelRow(id: Long) {
    val values = ContentValues().apply { put(Events.STATUS, Events.STATUS_CANCELED) }
    check(resolver.update(event(id), values, null, null) == 1) { "Event not found" }
  }

  /** Changed and removed occurrences of a series, by their original time. */
  fun exceptions(seriesId: Long): List<Map<String, Any?>> = query(
    Events.CONTENT_URI, arrayOf(Events._ID, Events.ORIGINAL_INSTANCE_TIME),
    "${Events.ORIGINAL_ID} = ? AND ${Events.DELETED} = 0", arrayOf(seriesId.toString()), null,
  ) { c -> mapOf("id" to c.getString(0), "time" to c.getLong(1).toDouble()) }

  /** Keep an exception attached to a series that is about to move. Call before `update`, which redraws the series. */
  fun moveException(id: Long, time: Long) {
    val values = ContentValues().apply { put(Events.ORIGINAL_INSTANCE_TIME, time) }
    check(resolver.update(event(id), values, null, null) == 1) { "Event not found" }
  }

  /** For phones without any account: a calendar that stays on the device. */
  fun createLocalCalendar(title: String, color: Int): Long {
    val account = "Aether"
    val uri = asOwner(Calendars.CONTENT_URI, account)
    val values = ContentValues().apply {
      put(Calendars.ACCOUNT_NAME, account)
      put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
      put(Calendars.NAME, title)
      put(Calendars.CALENDAR_DISPLAY_NAME, title)
      put(Calendars.CALENDAR_COLOR, color)
      put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER)
      put(Calendars.OWNER_ACCOUNT, account)
      put(Calendars.VISIBLE, 1)
      put(Calendars.SYNC_EVENTS, 1)
    }
    return ContentUris.parseId(resolver.insert(uri, values) ?: error("Could not create a calendar"))
  }

  private fun values(e: EventInput) = ContentValues().apply {
    put(Events.TITLE, e.title)
    put(Events.DESCRIPTION, e.notes)
    put(Events.EVENT_LOCATION, e.location)
    put(Events.ALL_DAY, if (e.allDay) 1 else 0)
    put(Events.DTSTART, e.start)
    put(Events.EVENT_TIMEZONE, if (e.allDay) "UTC" else e.timeZone)
    putNull(Events.EVENT_END_TIMEZONE)
    // A repeating event has a duration, a single one has an end; never both.
    if (e.rrule != null) {
      put(Events.RRULE, e.rrule)
      put(Events.DURATION, duration(e.start, e.end, e.allDay))
      putNull(Events.DTEND)
    } else {
      putNull(Events.RRULE)
      putNull(Events.DURATION)
      put(Events.DTEND, e.end)
    }
  }

  private fun writeExtras(id: Long, e: EventInput) {
    val ops = ArrayList<ContentProviderOperation>()
    e.reminders?.let { list ->
      ops += ContentProviderOperation.newDelete(Reminders.CONTENT_URI)
        .withSelection("${Reminders.EVENT_ID} = ?", arrayOf(id.toString())).build()
      list.distinct().forEach { minutes ->
        ops += ContentProviderOperation.newInsert(Reminders.CONTENT_URI)
          .withValue(Reminders.EVENT_ID, id)
          .withValue(Reminders.MINUTES, minutes)
          .withValue(Reminders.METHOD, Reminders.METHOD_ALERT).build()
      }
    }
    e.guests?.let { wanted ->
      // Keep the rows, and so the replies, of people who are still invited.
      val current = guests(id)
      val have = current.mapNotNull { (it["email"] as String?)?.lowercase() }.toSet()
      val want = wanted.map { it.email.lowercase() }.toSet()
      current.filter { it["organizer"] != true && (it["email"] as String?)?.lowercase() !in want }.forEach {
        ops += ContentProviderOperation.newDelete(ContentUris.withAppendedId(Attendees.CONTENT_URI, (it["row"] as Double).toLong())).build()
      }
      wanted.filter { it.email.lowercase() !in have }.forEach {
        ops += ContentProviderOperation.newInsert(Attendees.CONTENT_URI)
          .withValue(Attendees.EVENT_ID, id)
          .withValue(Attendees.ATTENDEE_EMAIL, it.email)
          .withValue(Attendees.ATTENDEE_NAME, it.name)
          .withValue(Attendees.ATTENDEE_RELATIONSHIP, Attendees.RELATIONSHIP_ATTENDEE)
          .withValue(Attendees.ATTENDEE_TYPE, Attendees.TYPE_REQUIRED)
          .withValue(Attendees.ATTENDEE_STATUS, Attendees.ATTENDEE_STATUS_INVITED).build()
      }
    }
    if (ops.isNotEmpty()) resolver.applyBatch(CalendarContract.AUTHORITY, ops)
  }

  private fun reminders(ids: List<String>): Map<String, List<Int>> {
    val out = HashMap<String, MutableList<Int>>()
    ids.chunked(500).forEach { part ->
      query(
        Reminders.CONTENT_URI, arrayOf(Reminders.EVENT_ID, Reminders.MINUTES),
        "${Reminders.EVENT_ID} IN (${part.joinToString(",") { "?" }})", part.toTypedArray(), null,
      ) { c -> c.getString(0) to c.getInt(1) }.forEach { (id, minutes) ->
        // -1 means "the calendar's default", which other apps show as 10 minutes.
        out.getOrPut(id) { ArrayList() } += if (minutes < 0) 10 else minutes
      }
    }
    return out
  }

  private fun guests(id: Long): List<Map<String, Any?>> = query(
    Attendees.CONTENT_URI,
    arrayOf(Attendees._ID, Attendees.ATTENDEE_EMAIL, Attendees.ATTENDEE_NAME, Attendees.ATTENDEE_STATUS, Attendees.ATTENDEE_RELATIONSHIP),
    "${Attendees.EVENT_ID} = ?", arrayOf(id.toString()), null,
  ) { c ->
    mapOf(
      "row" to c.getLong(0).toDouble(),
      "email" to c.getString(1),
      "name" to c.getString(2),
      "status" to status(c.getInt(3)),
      "organizer" to (c.getInt(4) == Attendees.RELATIONSHIP_ORGANIZER),
    )
  }

  private fun <T> query(uri: Uri, columns: Array<String>, where: String?, args: Array<String>?, order: String?, row: (Cursor) -> T): List<T> =
    resolver.query(uri, columns, where, args, order)?.use { c ->
      ArrayList<T>(c.count).also { while (c.moveToNext()) it += row(c) }
    } ?: emptyList()

  companion object {
    private fun status(value: Int) = when (value) {
      Attendees.ATTENDEE_STATUS_ACCEPTED -> "accepted"
      Attendees.ATTENDEE_STATUS_DECLINED -> "declined"
      Attendees.ATTENDEE_STATUS_TENTATIVE -> "tentative"
      else -> "pending"
    }

    private fun event(id: Long) = ContentUris.withAppendedId(Events.CONTENT_URI, id)
    private fun exception(id: Long) = ContentUris.withAppendedId(Events.CONTENT_EXCEPTION_URI, id)
    private fun hex(color: Int) = String.format("#%06X", color and 0xFFFFFF)

    fun duration(start: Long, end: Long, allDay: Boolean): String =
      if (allDay) "P${maxOf(1, (end - start) / 86_400_000)}D" else "P${maxOf(0, (end - start) / 1000)}S"

    private val DURATION = Regex("""^([+-]?)P(?:(\d+)W)?(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$""")

    /** RFC 5545 durations, plus Android's own "P3600S" without the T. */
    fun durationMs(text: String?): Long {
      val m = DURATION.find(text ?: return 0) ?: return 0
      val (w, d, h, min, s) = m.groupValues.drop(2).map { it.toLongOrNull() ?: 0 }
      return ((((w * 7 + d) * 24 + h) * 60 + min) * 60 + s) * 1000
    }
  }
}
