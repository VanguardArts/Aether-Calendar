---
name: expo-calendar update gotchas
description: Non-obvious expo-calendar behaviors that have bitten this project.
---

- `updateEventAsync` treats OMITTED fields as "unchanged", not "clear". To turn
  a recurring event back into a one-off you must explicitly pass
  `recurrenceRule: null` — leaving it out keeps the old rule.
  **Why:** a recurring->once edit silently did nothing until we sent null.
- expo-calendar / CalendarContract exposes no per-event color (only calendar
  color). Persist a user's chosen event color yourself if it must survive
  reload.
