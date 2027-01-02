<p align="center"><img src="assets/images/icon.png" width="96" alt="Aether Calendar icon"></p>

# Aether Calendar

A private, local-first calendar and task app for Android and iOS.

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-8B7CF6.svg)](LICENSE)

Aether shows the calendars already on your phone and adds a private one that is
encrypted and visible only in Aether. There is no Aether account, no tracking
and no advertising. If you want to sync, you can connect your own CalDAV server.

> [!IMPORTANT]
> **Testers wanted.** Aether Calendar has only been tested on an Android 14
> emulator, not on real phones. Until it has, expect bugs: export your calendars
> before you rely on it, and try it with a calendar you can afford to lose.
>
> If you try it, please [open an issue](https://github.com/VanguardArts/Aether-Calendar/issues/new) with your phone model, Android
> version and what worked or didn't, even if everything did. We most need to hear
> about reminders, synced calendars (such as Google), fingerprint unlock, widgets
> and CalDAV. Issues are public, so leave out private event details.

## Screenshots

| Month | Day | Agenda |
| --- | --- | --- |
| ![Month view](screenshots/month.png) | ![Day view with overlapping events](screenshots/day.png) | ![Agenda view](screenshots/agenda.png) |

| Event editor | Tasks | Week, light theme |
| --- | --- | --- |
| ![Event editor](screenshots/editor.png) | ![Tasks](screenshots/tasks.png) | ![Week view in the light theme](screenshots/week-light.png) |

The screenshots show the app's browser preview with sample data.

## Features

- **Month, week, day and agenda views**, with overlapping events side by side
  and events lasting several days drawn as one bar.
- **Your phone's calendars and a private one.** Private events are encrypted on
  the phone with a key held by the Android Keystore or iOS Keychain.
- **Repeating events done properly.** Change or delete one event, this and the
  following ones, or the whole series. Repeat every few days, on chosen
  weekdays, on "the second Tuesday", until a date or a number of times.
- **Quick add.** Type "Lunch with Sam tomorrow 13:00 @ Cafe".
- **Drag to reschedule**, with undo.
- **Reminders** scheduled by the app itself, without a push service.
- **Tasks** with due dates, priorities and reminders. A task can repeat: tick it
  off and it moves on to its next date.
- **Event details at a glance**, with links, addresses, phone numbers and video
  calls ready to tap.
- **Answer invitations** with yes, maybe or no (see [Good to know](#good-to-know)).
- **CalDAV sync** for events and tasks, directly with your own server.
- **Time zones, guests, colors, places and notes.**
- **Import and export** `.ics` files, and create encrypted backups. On Android,
  Aether can also back up by itself to a folder you choose, and open `.ics` files
  and "Add to calendar" from other apps.
- **App lock** with fingerprint, face or screen lock. It also hides the app in
  the app switcher and, by default, event titles in the home-screen widgets.
- **Home-screen widgets** for the month and the agenda.
- **Five languages:** English, Romanian, German, Spanish and French.

## Install

| Platform | Format | Status |
| --- | --- | --- |
| Android 7.0 or later | `.apk` | Signed file on the Releases page |
| iPhone and iPad | none yet | [Build it yourself](#build-from-source) on a Mac |
| Linux, Windows, macOS | none | Aether is a phone app |

### Android (7.0 or later)

1. Download the newest `aether-calendar-….apk` from
   [Releases](https://github.com/VanguardArts/Aether-Calendar/releases).
2. Open it on your phone. Android asks you to allow installs from the app you
   opened it with.

### Not available yet

- **iPhone and iPad:** the code supports iOS 15.1 and later (widgets need iOS
  17), but no build is published. You can [build it yourself](#build-from-source)
  on a Mac.
- **Google Play and the App Store.**
- **Browser:** `pnpm dev` runs a preview for development. It stores data
  unencrypted in the browser and cannot reach phone calendars or CalDAV servers.

## Usage

- Open **Aether Calendar** from your app list. It asks before it reads your
  phone's calendars, and works without them.
- Tap **+** to add an event in words, or tap an empty time slot to open the full
  editor at that time.
- Tap an event to see its details, then **Edit** to change it.
- Touch and hold an event in the week or day view, then drag it.
- Tap the layers button to show or hide calendars.
- **Settings** holds the language, reminders, app lock, CalDAV accounts, import,
  export and backups.
- To add a widget, touch and hold an empty spot on your home screen and choose
  **Widgets**.

### CalDAV

Enter your server's address, username and password in **Settings → CalDAV
accounts**. Use an app password if your provider offers one; iCloud requires it.
Only secure (`https`) servers are accepted. If the same event changed on both
sides, the server's version stays and yours is kept next to it as a copy.

### Automatic backups (Android)

**Settings → Automatic backup** asks for a passphrase and a folder. Aether then
writes an encrypted backup about once a day if something changed, and keeps the
last 10. A folder that exists only on this phone does not help if you lose the
phone, so choose one that another app copies elsewhere, such as Nextcloud or
Syncthing. To open a backup, use **Settings → Restore backup** and the
passphrase.

### Good to know

- Backups contain the private calendar and tasks. Phone and CalDAV calendars
  live in their own accounts.
- Imported `.ics` files go to the private calendar or a CalDAV calendar.
- Aether does not send invitations itself. For phone and CalDAV calendars, the
  account behind the calendar does so if it supports it.
- You can answer invitations in CalDAV calendars and, on Android, in phone
  calendars. Whether the organizer hears about it depends on the calendar's
  account. iOS does not let apps answer invitations; Aether shows your answer.
- iOS does not let apps change the guests of an event.
- iOS widgets show phone calendars only, because the private calendar can be
  decrypted by the app alone.

## Update

Install the newer `.apk` over the old one. Your data stays.

From version 1.0.1, Aether on Android can tell you when there is a newer one.
**Settings → Updates** has three choices:

| Choice | What it does |
| --- | --- |
| Automatic | Asks GitHub once a day, when you open the app |
| Manual (default) | Asks GitHub only when you tap **Check for updates** |
| Off | Never asks |

Aether opens the download page but does not install anything itself. Version
1.0.0 has no update check, so install 1.0.1 by hand.

## Uninstall

> ⚠️ **Export your data first.** Uninstalling permanently deletes the private
> calendar, tasks and CalDAV passwords. Use **Settings → Create encrypted
> backup**, and keep the passphrase: nobody can open the backup without it.

| Platform | Remove the app | What is deleted |
| --- | --- | --- |
| Android | Settings → Apps → Aether Calendar → Uninstall | Private calendar, tasks, settings |
| iOS | Touch and hold the icon → Remove App → Delete App | Private calendar, tasks, settings |

Events in your phone's own calendars and on CalDAV servers are not deleted. The
"Aether" calendar that the app creates on Android phones without any calendar
also stays in Android's calendar storage. So do automatic backups, in the folder
you chose.

## Privacy

- Aether connects to the internet only for CalDAV accounts you add, and on Android
  to ask GitHub about [updates](#update). By default it asks only when you tap the
  button.
- Events you put in a phone calendar that syncs, such as a Google calendar, are
  synced by that account as usual.
- The app contains no analytics, advertising or crash reporting.

See the [privacy policy](PRIVACY.md) for details.

## Build from source

You need Node.js 22 or later and [pnpm](https://pnpm.io/). Android builds also
need JDK 17 and the Android SDK; iOS builds need a Mac with Xcode.

```bash
pnpm install
pnpm dev          # browser preview
pnpm android      # build and run on a connected Android phone or emulator
pnpm ios          # build and run on an iOS simulator
pnpm check        # typecheck and tests
```

Expo Go is not enough, because Aether has its own native calendar module.
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit
together, and [docs/RELEASING.md](docs/RELEASING.md) how releases are signed.

## Contributing

Issues and pull requests are welcome. Please run `pnpm check` first, and add a
test when you change how dates, repeats or sync work. If you change the native
Android module, also run `scripts/emulator-test.sh` with an emulator running.

## License

[GPL-3.0-or-later](LICENSE) © 2026 [Vanguard Arts SRL](https://vanguardarts.vip/).

You may use, change and share Aether. If you distribute it or a changed version,
you must pass on the source code under the same license.

## Vanguard Arts

Aether Calendar is made by **Vanguard Arts SRL**.

- **Website:** https://vanguardarts.vip/
- **Contact and support:** https://vanguardarts.vip/contact
