import { Platform } from "react-native";

import { native } from "@/modules/aether-native";

/** Redraw the home-screen widgets after a change. */
export async function refreshWidgets(hideDetails: boolean): Promise<void> {
  try {
    if (Platform.OS === "ios") return void (await native?.updateWidgets(hideDetails));
    if (Platform.OS !== "android") return;
    // Loaded late, because the package only exists on Android.
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { requestWidgetUpdate } = require("react-native-android-widget") as typeof import("react-native-android-widget");
    const { renderWidget } = require("@/widgets/render") as typeof import("@/widgets/render");
    /* eslint-enable @typescript-eslint/no-require-imports */
    await Promise.all(
      ["Month", "Agenda"].map((widgetName) => requestWidgetUpdate({ widgetName, renderWidget: () => renderWidget(widgetName), widgetNotFound: () => {} })),
    );
  } catch (e) {
    console.warn("Could not refresh the widgets", e);
  }
}
