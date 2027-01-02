package expo.modules.aether

import android.Manifest
import android.database.ContentObserver
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.CalendarContract
import androidx.core.app.NotificationManagerCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.util.TimeZone

class GuestRecord : Record {
  @Field val email: String = ""
  @Field val name: String? = null
}

class EventRecord : Record {
  @Field val title: String = ""
  @Field val notes: String? = null
  @Field val location: String? = null
  @Field val allDay: Boolean = false
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val timeZone: String = "UTC"
  @Field val rrule: String? = null
  @Field val reminders: List<Int>? = null
  @Field val guests: List<GuestRecord>? = null

  fun toInput() = EventInput(
    title, notes, location, allDay, start.toLong(), end.toLong(), timeZone, rrule, reminders, guests?.map { Guest(it.email, it.name) },
  )
}

class AetherModule : Module() {
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val store by lazy { CalendarStore(context) }
  private val calendar = arrayOf(Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR)
  private var observer: ContentObserver? = null

  override fun definition() = ModuleDefinition {
    Name("AetherNative")
    Events("onCalendarChange", "onIncoming")

    AsyncFunction("getCalendarPermission") { promise: Promise ->
      Permissions.getPermissionsWithPermissionsManager(appContext.permissions, promise, *calendar)
    }
    AsyncFunction("requestCalendarPermission") { promise: Promise ->
      Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *calendar)
    }
    AsyncFunction("notificationsAllowed") { NotificationManagerCompat.from(context).areNotificationsEnabled() }
    AsyncFunction("requestNotifications") { promise: Promise ->
      if (Build.VERSION.SDK_INT >= 33) {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.POST_NOTIFICATIONS)
      } else {
        promise.resolve(null)
      }
    }

    AsyncFunction("getCalendars") { store.calendars() }
    AsyncFunction("getInstances") { from: Double, to: Double, text: String? -> store.instances(from.toLong(), to.toLong(), text) }
    AsyncFunction("getSeries") { id: String -> store.series(id.toLong()) }
    AsyncFunction("insertEvent") { calendarId: String, e: EventRecord -> store.insert(calendarId.toLong(), e.toInput()).toString() }
    AsyncFunction("updateEvent") { id: String, e: EventRecord -> store.update(id.toLong(), e.toInput()) }
    AsyncFunction("deleteEvent") { id: String -> store.delete(id.toLong()) }
    AsyncFunction("setRule") { id: String, rrule: String -> store.setRule(id.toLong(), rrule) }
    AsyncFunction("saveException") { id: String, instance: Double, e: EventRecord ->
      store.saveException(id.toLong(), instance.toLong(), e.toInput()).toString()
    }
    AsyncFunction("cancelInstance") { id: String, instance: Double -> store.cancelInstance(id.toLong(), instance.toLong()) }
    AsyncFunction("cancelRow") { id: String -> store.cancelRow(id.toLong()) }
    AsyncFunction("getExceptions") { id: String -> store.exceptions(id.toLong()) }
    AsyncFunction("moveException") { id: String, time: Double -> store.moveException(id.toLong(), time.toLong()) }
    AsyncFunction("createLocalCalendar") { title: String, color: String ->
      store.createLocalCalendar(title, Color.parseColor(color)).toString()
    }

    AsyncFunction("setReminders") { items: String, channel: String, hidden: String ->
      ReminderStore(context).replace(items, channel, hidden)
    }
    AsyncFunction("respond") { id: String, instance: Double?, status: String -> store.respond(id.toLong(), instance?.toLong(), status) }

    OnNewIntent { intent ->
      // Keep it, because Android goes on returning the one the app was started with.
      appContext.currentActivity?.intent = intent
      if (Incoming.concerns(intent)) sendEvent("onIncoming", emptyMap<String, Any>())
    }
    AsyncFunction("takeIncoming") { Incoming.take(context, appContext.currentActivity?.intent) }

    AsyncFunction("getTimeZones") { TimeZone.getAvailableIDs().toList() }

    OnStartObserving {
      if (observer == null) {
        observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
          override fun onChange(selfChange: Boolean) = sendEvent("onCalendarChange", emptyMap<String, Any>())
        }.also {
          try {
            context.contentResolver.registerContentObserver(CalendarContract.CONTENT_URI, true, it)
          } catch (e: SecurityException) {
            observer = null // no calendar access yet
          }
        }
      }
    }
    OnStopObserving { stopObserving() }
    OnDestroy { stopObserving() }
  }

  private fun stopObserving() {
    observer?.let { appContext.reactContext?.contentResolver?.unregisterContentObserver(it) }
    observer = null
  }
}
