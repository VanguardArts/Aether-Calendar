/**
 * Keeps the home-screen widgets in sync with the in-app calendar.
 *
 * Always persists a compact event snapshot to AsyncStorage (harmless on web /
 * iOS). On Android it additionally asks the native module to redraw any placed
 * widgets. The native import is lazy and Android-gated so the web/Expo Go
 * preview never touches native widget code.
 */

import { Platform } from "react-native";

import type { AetherEvent } from "@/lib/calendar/types";

import { writeWidgetEvents } from "./widgetStore";
import type { WidgetEvent } from "./widgetTypes";

function toWidgetEvents(events: AetherEvent[]): WidgetEvent[] {
  return events.map((e) => ({
    id: e.id,
    title: e.title,
    start: e.startDate,
    end: e.endDate,
    allDay: e.allDay,
    color: e.color,
  }));
}

export async function syncWidgets(events: AetherEvent[]): Promise<void> {
  try {
    await writeWidgetEvents(toWidgetEvents(events));

    if (Platform.OS !== "android") return;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestWidgetUpdate } = require("react-native-android-widget");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { renderWidget } = require("@/widgets/render");

    await Promise.all(
      ["Month", "Agenda"].map((name) =>
        requestWidgetUpdate({
          widgetName: name,
          renderWidget: () => renderWidget(name),
          widgetNotFound: () => {},
        }),
      ),
    );
  } catch (err) {
    console.warn("Failed to sync widgets", err);
  }
}
