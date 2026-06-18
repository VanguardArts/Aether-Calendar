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
- The app↔widget data channel is AsyncStorage: the app writes a compact event
  snapshot + widget UI state; the headless task and `requestWidgetUpdate` read
  it. Widgets do NOT read CalendarContract directly.
- Custom entry `index.js` boots `expo-router/entry` then registers the headless
  task on Android; `package.json` "main" must point at it, not
  `expo-router/entry`.
- Widget JSX uses only the library's `FlexWidget`/`TextWidget` etc. Colors must
  be `#${string}` (HexColor) — cast via the `hex()` helper.
- OPEN_APP / OPEN_URI taps are handled natively (not emitted to the task
  handler); only custom clickActions (prev/next/mode) reach the handler.
