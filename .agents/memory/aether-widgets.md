---
name: Aether Calendar widgets
description: Constraint on delivering real Android home-screen widgets in an Expo app.
---

Aether Calendar requires two home-screen widgets (month + agenda). True
home-screen widgets are native Android App Widgets and cannot run in Expo Go.

**Why:** App Widgets need native code/config baked into a custom dev/EAS build;
Expo Go only runs the JS app, so a real launcher widget cannot be previewed
there.

**How to apply:** The in-app "Widgets" tab renders live previews of both
widgets so the feature is demonstrable now. Promoting them to actual launcher
widgets is a follow-up requiring a custom build (e.g. a config plugin / native
widget module), not achievable via Expo Go.
