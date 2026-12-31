import { useEffect } from "react";
import { AppState } from "react-native";

import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { canCheckUpdates, checkQuietly } from "@/lib/data/updates";
import { t } from "@/lib/i18n";

/** Looks for updates when the app is opened, if that was turned on. Draws nothing. */
export function UpdateCheck() {
  const { updates } = useSettings();
  const { notify } = useCalendar();
  useEffect(() => {
    if (!canCheckUpdates || updates !== "auto") return;
    let live = true;
    const run = () => void checkQuietly().then((v) => {
      if (v && live) notify(t("updateToast", { v }));
    });
    run();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") run();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [updates, notify]);
  return null;
}
