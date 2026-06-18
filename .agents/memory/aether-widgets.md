---
name: Aether Calendar widgets
description: How the real Android home-screen widgets are wired in this Expo app.
---

Aether Calendar ships two real Android App Widgets (month + agenda) via
`react-native-android-widget`, plus an in-app "Widgets" tab that previews them
with normal RN components.

**Why:** Real launcher widgets need native code and only run in a custom
dev/EAS build — never in Expo Go or the web preview. The in-app preview exists
so the feature is visible in the Replit web preview, which the native widgets
cannot be.

**How to apply:**
- All `react-native-android-widget` imports are Android-gated (lazy `require`
  inside `Platform.OS === "android"`), because the web/Expo Go bundle must not
  load native widget code. The library itself is import-safe (falls back to a
  `noopModule` off-Android), but keep registration/`requestWidgetUpdate` gated.
- Widgets read calendar events DIRECTLY from CalendarContract (via the same
  `createBackend().getEvents()` the app uses) inside the render flow — there is
  NO separate event cache. Only widget UI/presentation state (month/agenda
  offset + mode) is persisted in AsyncStorage. The app just calls
  `requestWidgetUpdate` after CRUD to nudge a redraw.
  **Why:** code review rejected an AsyncStorage event snapshot as a second
  source of truth; widget + app must share one underlying data source.
- Custom entry `index.js` boots `expo-router/entry` then registers the headless
  task on Android; `package.json` "main" must point at it, not
  `expo-router/entry`.
- Widget JSX uses only the library's `FlexWidget`/`TextWidget` etc. Colors must
  be `#${string}` (HexColor) — cast via the `hex()` helper.
- OPEN_APP / OPEN_URI taps are handled natively (not emitted to the task
  handler); only custom clickActions (prev/next/mode) reach the handler.
- Month widget day cells use OPEN_URI `mobile:///?date=YYYY-MM-DD`; the calendar
  index screen reads `date` via `useLocalSearchParams` and focuses that day.
- expo-calendar / CalendarContract has NO per-event color field. User-chosen
  event color is kept in a local AsyncStorage overlay (eventId -> hex) in
  NativeBackend, merged in getEvents, so the choice survives reload.
