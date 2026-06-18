/**
 * Asks the native module to redraw any placed home-screen widgets. Each redraw
 * re-queries CalendarContract directly (see widgets/render.tsx), so there is no
 * separate event cache to keep in sync — this just nudges the widgets to
 * refresh after the app changes calendar data.
 *
 * The native import is lazy and Android-gated so the web / Expo Go preview
 * never touches native widget code.
 */

import { Platform } from "react-native";

export async function refreshWidgets(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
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
    console.warn("Failed to refresh widgets", err);
  }
}
