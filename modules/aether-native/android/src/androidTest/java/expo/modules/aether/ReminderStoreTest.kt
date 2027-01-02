package expo.modules.aether

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import java.util.TimeZone

@RunWith(AndroidJUnit4::class)
class ReminderStoreTest {
  private val instrumentation = InstrumentationRegistry.getInstrumentation()
  private val context = instrumentation.targetContext

  @Test fun ringsWhatIsDueAndKeepsTheRest() {
    if (Build.VERSION.SDK_INT >= 33) {
      instrumentation.uiAutomation.grantRuntimePermission(context.packageName, Manifest.permission.POST_NOTIFICATIONS)
    }
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.cancelAll()
    val now = System.currentTimeMillis() + 60_000
    val store = ReminderStore(context)
    fun item(id: String, at: Long, until: Long) = """{"id":"$id","at":$at,"title":"Dentist $id","body":"b","url":"aether://","until":$until}"""
    store.replace("[${item("over", now - 9, now - 1)},${item("due", now - 5, now + 5)},${item("later", now + 3_600_000, now + 7_200_000)}]", "Reminders", "Reminder")

    val saved = context.getSharedPreferences("aether.reminders", Context.MODE_PRIVATE).getString("items", "")!!
    assertFalse("titles must not be stored in the clear", saved.contains("Dentist"))
    assertEquals(3, store.load().size)

    assertEquals(2, store.ring(now))
    Thread.sleep(1000)
    assertEquals(listOf("due"), manager.activeNotifications.map { it.tag })
    assertEquals(listOf("later"), store.load().map { it.getString("id") })
  }

  @Test fun followsATraveller() {
    val store = ReminderStore(context)
    val home = TimeZone.getDefault()
    try {
      TimeZone.setDefault(TimeZone.getTimeZone("Europe/Bucharest"))
      // 5 January 2035: 9:00 in Bucharest is 7:00 UTC and 2:00 in New York.
      val nine = 2_051_593_200_000L
      store.replace(
        """[{"id":"day","at":$nine,"until":${nine + 1000},"title":"Birthday","body":"today","url":"a","wall":"2035-01-05T09:00:00"},
           {"id":"call","at":${nine - 600_000},"until":${nine + 1000},"title":"Call","body":"today, 09:00 · Room 1","url":"a",
            "start":$nine,"when":"today, 09:00","clock":"HH:mm","days":["today","tomorrow"],"lang":"en"}]""",
        "Reminders", "Reminder",
      )
      TimeZone.setDefault(TimeZone.getTimeZone("America/New_York"))
      store.timeZoneChanged()
      val items = store.load().associateBy { it.getString("id") }
      assertEquals(nine + 7 * 3_600_000, items["day"]!!.getLong("at"))
      assertEquals(nine + 7 * 3_600_000 + 1000, items["day"]!!.getLong("until"))
      assertEquals(nine - 600_000, items["call"]!!.getLong("at"))
      assertEquals("today, 02:00 · Room 1", items["call"]!!.getString("body"))
    } finally {
      TimeZone.setDefault(home)
      store.replace("[]", "Reminders", "Reminder")
    }
  }
}
