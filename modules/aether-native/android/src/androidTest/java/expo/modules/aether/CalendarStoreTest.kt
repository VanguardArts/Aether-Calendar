package expo.modules.aether

import android.Manifest
import android.content.ContentUris
import android.content.ContentValues
import android.provider.CalendarContract
import android.provider.CalendarContract.Calendars
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Runs against Android's real calendar provider. */
@RunWith(AndroidJUnit4::class)
class CalendarStoreTest {
  @get:Rule
  val permissions: GrantPermissionRule =
    GrantPermissionRule.grant(Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR)

  private val context = InstrumentationRegistry.getInstrumentation().targetContext
  private val store = CalendarStore(context)
  private var calendar = 0L
  private val zone = "Europe/Bucharest"
  private val from = at("2027-01-01 00:00")
  private val to = at("2027-04-01 00:00")

  private fun at(s: String, tz: String = zone) =
    SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { timeZone = TimeZone.getTimeZone(tz) }.parse(s)!!.time

  private fun input(
    title: String = "Standup", start: Long = at("2027-01-04 09:00"), end: Long = at("2027-01-04 09:30"),
    rrule: String? = null, reminders: List<Int>? = null, guests: List<Guest>? = null, allDay: Boolean = false,
  ) = EventInput(title, null, null, allDay, start, end, zone, rrule, reminders, guests)

  private fun all(text: String? = null) = store.instances(from, to, text).filter { it["calendarId"] == calendar.toString() }
  private fun begins() = all().map { (it["begin"] as Double).toLong() }

  @Before fun setUp() { calendar = store.createLocalCalendar("Test", 0x8B7CF6) }

  @After fun tearDown() {
    val uri = ContentUris.withAppendedId(Calendars.CONTENT_URI, calendar).buildUpon()
      .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
      .appendQueryParameter(Calendars.ACCOUNT_NAME, "Aether")
      .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL).build()
    context.contentResolver.delete(uri, null, null)
  }

  @Test fun editsASingleEventAndKeepsItsReminders() {
    val id = store.insert(calendar, input(reminders = listOf(10, 60)))
    store.update(id, input(title = "Renamed"))
    val row = all().single()
    assertEquals("Renamed", row["title"])
    assertEquals(setOf(10, 60), (row["reminders"] as List<*>).toSet())
    store.update(id, input(reminders = listOf(5)))
    assertEquals(listOf(5), all().single()["reminders"])
  }

  @Test fun keepsComplexRulesAndCanStopRepeating() {
    val rule = "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6"
    val id = store.insert(calendar, input(rrule = rule))
    assertEquals(6, all().size)
    store.update(id, input(title = "Sync", rrule = rule))
    assertEquals(rule, store.series(id)!!["rrule"])
    assertEquals(6, all().size)
    store.update(id, input())
    assertEquals(1, all().size)
    assertNull(store.series(id)!!["rrule"])
  }

  @Test fun changesOneOccurrence() {
    val id = store.insert(calendar, input(rrule = "FREQ=DAILY;COUNT=5", reminders = listOf(10)))
    val third = begins()[2]
    val row = store.saveException(id, third, input(title = "Moved", start = third + 3_600_000, end = third + 7_200_000))
    assertEquals(5, all().size)
    val moved = all().single { it["title"] == "Moved" }
    assertEquals(third + 3_600_000, (moved["begin"] as Double).toLong())
    assertEquals(third + 7_200_000, (moved["end"] as Double).toLong())
    assertEquals(id.toString(), moved["originalId"])
    assertEquals(third.toDouble(), moved["originalTime"])
    assertEquals(listOf(10), moved["reminders"])
    store.cancelRow(row)
    assertEquals(4, all().size)
    assertFalse(begins().contains(third))
  }

  @Test fun deletesOneOccurrenceFollowingOnesOrAll() {
    val id = store.insert(calendar, input(rrule = "FREQ=DAILY;COUNT=5"))
    val times = begins()
    store.cancelInstance(id, times[1])
    assertEquals(times - times[1], begins())
    store.setRule(id, "FREQ=DAILY;UNTIL=20270106T235959Z")
    assertEquals(listOf(times[0], times[2]), begins())
    store.delete(id)
    assertTrue(all().isEmpty())
    val left = context.contentResolver.query(
      CalendarContract.Events.CONTENT_URI, arrayOf("_id"), "calendar_id = ?", arrayOf(calendar.toString()), null,
    )!!.use { it.count }
    assertEquals(0, left)
  }

  @Test fun exceptionsFollowASeriesThatMoves() {
    val rule = "FREQ=DAILY;COUNT=5"
    val id = store.insert(calendar, input(rrule = rule))
    val times = begins()
    store.cancelInstance(id, times[1])
    store.saveException(id, times[2], input(title = "Moved", start = times[2] + 7_200_000, end = times[2] + 9_000_000))
    val hour = 3_600_000L
    val rows = store.exceptions(id)
    assertEquals(setOf(times[1].toDouble(), times[2].toDouble()), rows.map { it["time"] }.toSet())
    rows.forEach { store.moveException((it["id"] as String).toLong(), (it["time"] as Double).toLong() + hour) }
    store.update(id, input(start = times[0] + hour, end = times[0] + hour + 1_800_000, rrule = rule))
    assertEquals(listOf(times[0] + hour, times[2] + 2 * hour, times[3] + hour, times[4] + hour), begins())
  }

  @Test fun storesAllDayEventsOnTheRightDays() {
    val start = at("2027-01-15 00:00", "UTC")
    val end = at("2027-01-18 00:00", "UTC")
    val id = store.insert(calendar, input(start = start, end = end, allDay = true))
    val row = all().single()
    assertEquals(listOf(start.toDouble(), end.toDouble(), true), listOf(row["begin"], row["end"], row["allDay"]))
    store.update(id, input(start = start, end = end, allDay = true, rrule = "FREQ=YEARLY"))
    assertEquals(end.toDouble(), store.series(id)!!["end"])
  }

  @Test fun findsEventsThatStartedBeforeTheRange() {
    store.insert(calendar, input(start = at("2027-01-01 00:00"), end = at("2027-02-01 00:00")))
    val day = store.instances(at("2027-01-10 00:00"), at("2027-01-11 00:00"), null)
    assertEquals(1, day.count { it["calendarId"] == calendar.toString() })
  }

  @Test fun searchesLiterally() {
    store.insert(calendar, input(title = "100% done"))
    store.insert(calendar, input(title = "100 done"))
    assertEquals(1, all("100% D").size)
  }

  @Test fun addsAndRemovesGuestsWithoutLosingReplies() {
    val id = store.insert(calendar, input(guests = listOf(Guest("a@example.com", "Ann"), Guest("b@example.com", null))))
    val ann = guests(id).single { it["email"] == "a@example.com" }
    val uri = ContentUris.withAppendedId(CalendarContract.Attendees.CONTENT_URI, (ann["row"] as Double).toLong())
    context.contentResolver.update(uri, ContentValues().apply {
      put(CalendarContract.Attendees.ATTENDEE_STATUS, CalendarContract.Attendees.ATTENDEE_STATUS_ACCEPTED)
    }, null, null)
    store.update(id, input(guests = listOf(Guest("a@example.com", "Ann"), Guest("c@example.com", null))))
    assertEquals(setOf("a@example.com", "c@example.com"), guests(id).map { it["email"] }.toSet())
    assertEquals("accepted", guests(id).single { it["email"] == "a@example.com" }["status"])
  }

  @Suppress("UNCHECKED_CAST")
  private fun guests(id: Long) = (store.series(id)!!["guests"] as List<Map<String, Any?>>).filter { it["organizer"] != true }

  /** As a sync account would store it: organized by someone else, with "Aether", the owner, invited. */
  private fun invited(rrule: String? = null): Long {
    val uri = CalendarContract.Events.CONTENT_URI.buildUpon()
      .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
      .appendQueryParameter(Calendars.ACCOUNT_NAME, "Aether")
      .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL).build()
    val id = ContentUris.parseId(context.contentResolver.insert(uri, ContentValues().apply {
      put(CalendarContract.Events.CALENDAR_ID, calendar)
      put(CalendarContract.Events.TITLE, "Review")
      put(CalendarContract.Events._SYNC_ID, "invited-$calendar")
      put(CalendarContract.Events.ORGANIZER, "boss@example.com")
      put(CalendarContract.Events.HAS_ATTENDEE_DATA, 1)
      put(CalendarContract.Events.EVENT_TIMEZONE, zone)
      put(CalendarContract.Events.DTSTART, at("2027-01-04 09:00"))
      if (rrule == null) put(CalendarContract.Events.DTEND, at("2027-01-04 10:00"))
      else { put(CalendarContract.Events.RRULE, rrule); put(CalendarContract.Events.DURATION, "P3600S") }
    })!!)
    for ((email, status) in listOf("aether" to CalendarContract.Attendees.ATTENDEE_STATUS_INVITED, "ann@example.com" to CalendarContract.Attendees.ATTENDEE_STATUS_ACCEPTED)) {
      context.contentResolver.insert(CalendarContract.Attendees.CONTENT_URI, ContentValues().apply {
        put(CalendarContract.Attendees.EVENT_ID, id)
        put(CalendarContract.Attendees.ATTENDEE_EMAIL, email)
        put(CalendarContract.Attendees.ATTENDEE_RELATIONSHIP, CalendarContract.Attendees.RELATIONSHIP_ATTENDEE)
        put(CalendarContract.Attendees.ATTENDEE_STATUS, status)
      })
    }
    return id
  }

  @Test fun answersAnInvitation() {
    val id = invited()
    assertEquals("pending", all().single()["reply"])
    for (answer in listOf("accepted", "declined", "tentative")) {
      store.respond(id, null, answer)
      assertEquals(answer, all().single()["reply"])
    }
    assertEquals("accepted", guests(id).single { it["email"] == "ann@example.com" }["status"])
  }

  @Test fun answersForOneOccurrence() {
    val id = invited("FREQ=DAILY;COUNT=3")
    val second = begins()[1]
    store.respond(id, second, "declined")
    assertEquals(3, all().size)
    assertEquals(listOf("pending", "declined", "pending"), all().map { it["reply"] })
    // And again, now that this occurrence has a row of its own.
    store.respond((all()[1]["id"] as String).toLong(), null, "accepted")
    assertEquals(listOf("pending", "accepted", "pending"), all().map { it["reply"] })
  }

  @Test fun asksNoAnswerForYourOwnEvents() {
    store.insert(calendar, input(guests = listOf(Guest("a@example.com", "Ann"))))
    assertNull(all().single()["reply"])
  }

  @Test fun readsDurations() {
    assertEquals(3_600_000L, CalendarStore.durationMs("P3600S"))
    assertEquals(5_400_000L, CalendarStore.durationMs("PT1H30M"))
    assertEquals(172_800_000L, CalendarStore.durationMs("P2D"))
  }
}
