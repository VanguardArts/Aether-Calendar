# Changelog

## 1.0.1 (2026-12-31)

### Added

- Update checks on Android: automatic, manual (the default) or off. Aether shows
  what changed and opens the download page.

### Security

- Updated the libraries with known high-severity vulnerabilities. All but one are
  used only to build the app. The app contained the other one, but never called
  the vulnerable code.

## 1.0.0 (2026-12-31)

The first complete version.

### Fixed

- Editing an event no longer crashes on Android or removes its reminders.
- Editing a repeating event no longer moves the series or loses its rule.
- Deleting one event of a series no longer deletes the others.
- All-day events appear on the right days in every time zone and can last
  several days.
- The app lock stays closed when something goes wrong, appears before any
  event is shown, and no longer discards what you were writing.
- Overlapping events are drawn side by side.
- The default view is used at launch, and tapping a time slot opens that time.
- Search finds events ten years back and five years ahead, and no longer
  mistakes titles such as "Lunch 2" for dates.
- Changes made in other calendar apps appear without a restart.
- Moving an event to another calendar works on Android, and read-only calendars
  are no longer offered.
- Widgets follow your time format, week start, language and app lock.

### Added

- A private, encrypted calendar, and tasks.
- Agenda view, quick add, drag to reschedule and undo.
- Reminders, custom repeat rules, time zones and guests.
- CalDAV sync, `.ics` import and export, and encrypted backups.
- Show and hide calendars.
- Romanian, German, Spanish and French.
- Widgets for iOS.
- Labels for screen readers throughout the app.

### Changed

- The license is now GPL-3.0-or-later instead of MIT.
- Links to the app now start with `aethercalendar://`. Widgets placed with an
  earlier build must be added again.
- The Widgets tab is gone. Settings explains how to add widgets.

### Removed

- The unused API server, database and mockup projects.
