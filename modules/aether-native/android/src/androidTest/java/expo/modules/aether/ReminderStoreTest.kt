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
}
