# Privacy policy

This policy covers Aether Calendar, made by Vanguard Arts SRL. It applies from
version 1.0.0.

## In short

Vanguard Arts receives no data from the app. There is no Aether account, no
analytics, no advertising and no crash reporting.

## What the app uses

| Data | Why | Where it is kept |
| --- | --- | --- |
| Private events and tasks | To show and edit them | On your phone, encrypted. The key is in the Android Keystore or iOS Keychain. |
| Your phone's calendars, if you allow access | To show and edit them | In your phone's own calendar storage. Aether keeps only the colors you choose for single events. |
| CalDAV server address, username and password, if you add an account | To sync with that server | On your phone, encrypted |
| Upcoming reminders | To notify you on time | On your phone. On Android the list is encrypted; on iOS the system keeps it. |
| Key for automatic backups, if you turn them on (Android) | To encrypt each backup without asking for your passphrase | In secure storage protected by the Android Keystore. The passphrase itself is not kept. |
| Settings | To remember your choices | On your phone |

Fingerprints and faces are checked by your phone. The app only learns whether
the check succeeded.

## What leaves your phone

- If you add a CalDAV account, the events and tasks in its calendars are sent to
  and received from that server over an encrypted connection. The server's
  operator is responsible for what happens there.
- If you put an event in a phone calendar that belongs to an online account,
  such as Google or iCloud, that account syncs it. The app has no part in that.
- Files you export or share go where you send them. `.ics` files are not
  encrypted. Backups are encrypted with your passphrase.
- Automatic backups (Android) are encrypted and written to the folder you choose.
  If another app copies that folder elsewhere, such as a cloud app, the encrypted
  files go there too.
- If you answer an invitation, the answer is saved in that calendar. Its account
  or CalDAV server may send it to the organizer.
- Links, addresses, phone numbers and video calls in an event open in another app,
  and only when you tap them.
- On Android, from version 1.0.1, the app can ask GitHub whether there is a newer
  version. It does so only when you tap **Check for updates**, or once a day when
  you open the app if you choose **Automatic**. **Off** turns it off. The request
  contains nothing about you or your calendar, but like any website, GitHub sees
  your IP address
  ([GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)).
- Links in Settings open in your browser.

The app does not include its data in Android's cloud backups. On iOS, a device
backup can contain the encrypted private calendar but not its key, so it cannot
be read on another device. Use Aether's own encrypted backup to move to a new
phone.

## Permissions

| Permission | Used for |
| --- | --- |
| Calendars | Showing and editing the phone's calendars. The app works without it. |
| Notifications, exact alarms, start at boot | Reminders |
| Biometrics or Face ID | The app lock |
| Detect screen capture (Android 14 and later) | Needed by the component that keeps a locked app out of screenshots. Aether does not record or react to screenshots. |
| Internet | CalDAV accounts you add, and update checks on Android |

## Deleting your data

Uninstalling the app deletes everything it stores. On iOS, the encryption key
can remain in the Keychain, where it has nothing left to open. Events in your
phone's own calendars and on CalDAV servers are not deleted.

## Contact

Questions: https://vanguardarts.vip/contact
