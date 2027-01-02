import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useImport } from "@/components/useImport";
import { useCalendar } from "@/context/CalendarContext";
import { localDay } from "@/lib/core/tz";
import { readIcs } from "@/lib/data/transfer";
import { useT } from "@/lib/i18n";
import { draftFromIcs, draftFromIntent } from "@/lib/incoming";
import { editorOpens } from "@/lib/nav";
import { native } from "@/modules/aether-native";

/** Opens .ics files, new events and days that other Android apps hand over. Nothing is saved without asking. */
export function Incoming() {
  const t = useT();
  const router = useRouter();
  const { calendars, notify } = useCalendar();
  const { importAll, dialog } = useImport();
  const loaded = calendars.length > 0;

  const take = async () => {
    const x = await native!.takeIncoming();
    if (!x) return;
    if (x.kind === "day") return router.navigate({ pathname: "/", params: { date: localDay(new Date(x.at)) } });
    if (x.kind === "failed") return notify(t("importFailed"));
    if (x.kind === "event") {
      editorOpens({ draft: draftFromIntent(x) });
      return router.push("/event");
    }
    const parsed = readIcs(x.text);
    if (!parsed.events.length && !parsed.tasks.length) return notify(t("importNothing"));
    const draft = draftFromIcs(parsed);
    if (!draft) return importAll(parsed);
    editorOpens({ draft });
    router.push("/event");
  };
  const latest = useRef(take);
  latest.current = take;

  useEffect(() => {
    if (Platform.OS !== "android" || !native || !loaded) return;
    const run = () => void latest.current().catch((e) => {
      console.warn("Could not open", e);
      notify(t("importFailed"));
    });
    run();
    const sub = native.addListener("onIncoming", run);
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  return dialog;
}
