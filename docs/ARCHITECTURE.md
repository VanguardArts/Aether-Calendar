# Architecture

Aether is one Expo (React Native) app. There is no backend.

| Folder | What it does |
| --- | --- |
| `app/` | Screens (Expo Router) |
| `components/`, `hooks/`, `context/` | Interface and app state |
| `lib/core/` | Dates, repeats, storage format, iCalendar, encryption, quick add. Pure code, no React Native. |
| `lib/caldav/` | CalDAV client and sync. Pure code; the network is passed in. |
| `lib/data/` | Connects the core to the phone: files, keys, phone calendars, background work |
| `lib/i18n/` | Translations |
| `modules/aether-native/` | Our native module: phone calendars and reminders (Kotlin and Swift) |
| `widgets/`, `lib/widgets/` | Android home-screen widgets |
| `targets/widget/` | iOS home-screen widgets (SwiftUI) |

## Decisions

**Our own calendar module.** `expo-calendar` could not edit an event without
crashing or losing its reminders on Android, and could not change single events
of a series there. Android's provider and EventKit also differ, so
`lib/data/device.ts` does the splitting of series on Android and leaves it to
EventKit on iOS.

**Times.** Events are stored as wall-clock time plus a time zone, because "every
Monday at 9" must stay at 9 when the clocks change. All-day events are plain
dates with an exclusive end. On Android they are converted to and from midnight
UTC, which is how the provider stores them.

**Private store.** One JSON document, encrypted with XChaCha20-Poly1305. A
random 256-bit key is kept with `expo-secure-store`. A write goes to a new file
that then replaces the old one. If the file cannot be decrypted it is kept under
another name, never overwritten.

**Backups** use the same cipher with a key derived from the passphrase by scrypt
(N = 32768, r = 8, p = 1).

**Undo.** Deleting and dragging are shown at once but written five seconds
later, or as soon as the app goes to the background or something else is saved.

**CalDAV conflicts.** The server's version wins and the local one is kept as a
copy, so nothing is lost silently. Properties Aether does not know are kept.

**Reminders.** On Android one exact alarm is set for the nearest reminder, and
the list is encrypted. iOS allows 64 pending notifications, so the nearest 60
are planned. Both are refreshed whenever the app opens, after changes and by a
background task.

**The lock** covers the interface instead of removing it, so a half-written
event survives. Every error counts as "stay locked".

## Tests

- `pnpm test` covers `lib/`. CI runs it in four time zones.
- `scripts/test-caldav.sh` syncs with a real Radicale server.
- `scripts/emulator-test.sh` runs the Kotlin module against Android's real
  calendar provider.
- `scripts/launch-test.sh` starts a release build on an emulator.
