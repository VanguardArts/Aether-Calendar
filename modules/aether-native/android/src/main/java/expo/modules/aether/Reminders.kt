package expo.modules.aether

import android.Manifest
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Rings reminders without a server or Google services. The list is kept
 * encrypted, because it can hold titles from the private calendar, and only
 * the nearest reminder has an alarm at any time.
 */
class ReminderStore(private val context: Context) {
  private val prefs = context.getSharedPreferences("aether.reminders", Context.MODE_PRIVATE)

  /**
   * `items` is a JSON array of {id, at, title, body, url, until} plus, for
   * travellers, either `wall` (rings at that local time wherever you are) or
   * `start`, `when`, `clock`, `days` and `lang` (the time shown in `body`).
   */
  @Synchronized
  fun replace(items: String, channel: String, hidden: String) {
    prefs.edit().putString("items", encrypt(items)).putString("channel", channel).putString("hidden", hidden).apply()
    scheduleNext()
  }

  /** After a flight, "9:00 on the day" means nine o'clock there, and a meeting shows its time there. */
  @Synchronized
  fun timeZoneChanged() {
    val items = load()
    for (item in items) {
      if (item.has("wall")) {
        val at = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).parse(item.getString("wall"))!!.time
        item.put("until", item.optLong("until", Long.MAX_VALUE / 2) + at - item.getLong("at"))
        item.put("at", at)
      } else if (item.has("start")) {
        val text = whenText(item)
        item.put("body", item.getString("body").replaceFirst(item.getString("when"), text))
        item.put("when", text)
      }
    }
    if (items.isNotEmpty()) prefs.edit().putString("items", encrypt(JSONArray(items).toString())).apply()
    scheduleNext(items)
  }

  private fun whenText(item: JSONObject): String {
    val locale = Locale.forLanguageTag(item.getString("lang"))
    val start = Date(item.getLong("start"))
    fun day(ms: Long, add: Int) = Calendar.getInstance().run {
      timeInMillis = ms
      add(Calendar.DATE, add)
      get(Calendar.YEAR) * 1000 + get(Calendar.DAY_OF_YEAR)
    }
    val words = item.getJSONArray("days")
    val name = when (day(start.time, 0)) {
      day(item.getLong("at"), 0) -> words.getString(0)
      day(item.getLong("at"), 1) -> words.getString(1)
      else -> SimpleDateFormat("EEE d MMM", locale).format(start)
    }
    return "$name, ${SimpleDateFormat(item.getString("clock"), locale).format(start)}"
  }

  @Synchronized
  fun ring(now: Long = System.currentTimeMillis()): Int {
    val items = load()
    val (due, later) = items.partition { it.getLong("at") <= now }
    if (due.isEmpty()) {
      scheduleNext(later)
      return 0
    }
    // After a restart, skip reminders for things that are already over.
    due.filter { it.optLong("until", Long.MAX_VALUE) > now }.forEach(::notify)
    prefs.edit().putString("items", encrypt(JSONArray(later).toString())).apply()
    scheduleNext(later)
    return due.size
  }

  fun load(): List<JSONObject> = try {
    val raw = prefs.getString("items", null)?.let(::decrypt) ?: "[]"
    JSONArray(raw).let { a -> List(a.length()) { a.getJSONObject(it) } }
  } catch (e: Exception) {
    emptyList() // the key is gone (restored backup); the app fills it again
  }

  private fun scheduleNext(items: List<JSONObject> = load()) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    val intent = PendingIntent.getBroadcast(
      context, 1, Intent(context, ReminderReceiver::class.java).setAction(ACTION),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    alarms.cancel(intent)
    val at = items.minOfOrNull { it.getLong("at") } ?: return
    if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
      alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    } else {
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }
  }

  private fun notify(item: JSONObject) {
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    // The compat classes also work on Android 7, which has no channels.
    NotificationManagerCompat.from(context).createNotificationChannel(
      NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_HIGH)
        .setName(prefs.getString("channel", null) ?: "Reminders").build(),
    )
    val id = item.getString("id")
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      action = Intent.ACTION_VIEW
      data = Uri.parse(item.optString("url"))
    }
    val tap = open?.let {
      PendingIntent.getActivity(context, id.hashCode(), it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    fun builder(title: String) = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_aether)
      .setContentTitle(title)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setContentIntent(tap)
      .setAutoCancel(true)
    val notification = builder(item.getString("title"))
      .setContentText(item.optString("body"))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(builder(prefs.getString("hidden", null) ?: "Reminder").build())
      .build()
    NotificationManagerCompat.from(context).notify(id, 1, notification)
  }

  private fun key(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(KEY, null) as SecretKey?)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(
        KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build(),
      )
      generateKey()
    }
  }

  private fun encrypt(text: String): String {
    val cipher = Cipher.getInstance(CIPHER).apply { init(Cipher.ENCRYPT_MODE, key()) }
    return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
  }

  private fun decrypt(text: String): String {
    val all = Base64.decode(text, Base64.NO_WRAP)
    val cipher = Cipher.getInstance(CIPHER).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, all, 0, 12)) }
    return String(cipher.doFinal(all, 12, all.size - 12))
  }

  companion object {
    const val ACTION = "expo.modules.aether.REMINDER"
    const val CHANNEL = "reminders"
    private const val KEY = "aether.reminders"
    private const val CIPHER = "AES/GCM/NoPadding"
  }
}

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val store = ReminderStore(context.applicationContext)
    if (intent.action == Intent.ACTION_TIMEZONE_CHANGED) store.timeZoneChanged()
    store.ring()
  }
}
