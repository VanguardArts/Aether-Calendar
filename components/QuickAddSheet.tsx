import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";

import { Button, Field, Hint, Sheet } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { parseQuickAdd } from "@/lib/core/quickAdd";
import type { EventDraft } from "@/lib/core/types";
import { addDaysToDay, deviceTimeZone, localDateToWall, wallToLocalDate } from "@/lib/core/tz";
import { format, formatTime, isSameDay, nextHour } from "@/lib/dateUtils";
import { language, useT } from "@/lib/i18n";
import { editorOpens } from "@/lib/nav";
import { pickCalendar } from "@/lib/pickCalendar";

export function QuickAddSheet({ visible, day, onClose }: { visible: boolean; day: Date; onClose: () => void }) {
  const t = useT();
  const colors = useColors();
  const router = useRouter();
  const { calendars, save, notify } = useCalendar();
  const settings = useSettings();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setText("");
      setError(null);
    }
  }, [visible]);

  // A time without a date belongs to the day on screen.
  const parsed = useMemo(() => parseQuickAdd(text, language(), new Date(), day), [text, day]);

  const start = localDateToWall(nextHour(day));
  const draft: Partial<EventDraft> = parsed
    ? {
        title: parsed.title, location: parsed.location, allDay: parsed.allDay, start: parsed.start, end: parsed.end, rrule: parsed.rrule,
        timeZone: parsed.allDay ? null : deviceTimeZone(),
      }
    : { start };
  const more = () => {
    onClose();
    editorOpens({ draft });
    router.push("/event");
  };
  const add = async () => {
    if (!parsed) return more();
    try {
      await save(null, {
        ...(draft as EventDraft), calendarId: pickCalendar(calendars, settings.defaultCalendar), attendees: [], color: null,
        reminders: parsed.allDay || settings.defaultReminder === null ? [] : [settings.defaultReminder],
      }, "all");
      onClose();
      notify(t("eventSaved"));
    } catch (e) {
      console.warn("Could not save the event", e);
      setError(t("saveFailed"));
    }
  };

  let when = "";
  if (parsed) {
    const s = wallToLocalDate(parsed.start), e = wallToLocalDate(parsed.allDay ? addDaysToDay(parsed.end, -1) : parsed.end);
    when = format(s, "EEE d MMM yyyy");
    if (parsed.allDay) when += isSameDay(s, e) ? ` · ${t("allDay")}` : ` – ${format(e, "EEE d MMM")}`;
    else when += ` · ${formatTime(s, settings.timeFormat)} – ${formatTime(e, settings.timeFormat)}`;
    const freq = /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.exec(parsed.rrule ?? "")?.[1];
    if (freq) when += ` · ${t(({ DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" } as const)[freq as "DAILY"])}`;
  }
  return (
    <Sheet visible={visible} title={t("quickAdd")} onClose={onClose} action={{ label: t("close"), onPress: onClose }}>
      <Field label={t("quickAdd")} placeholder={t("quickAddHint")} value={text} onChangeText={setText} autoFocus returnKeyType="done" onSubmitEditing={() => void add()} />
      {error ? <Hint error>{error}</Hint> : null}
      {parsed ? (
        <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 4, paddingVertical: 8 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: colors.foreground }}>{parsed.title}</Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: colors.mutedForeground, marginTop: 4 }}>{[when, parsed.location].filter(Boolean).join(" · ")}</Text>
        </View>
      ) : null}
      <View style={{ gap: 8, marginTop: 10 }}>
        <Button label={t("add")} disabled={!parsed} onPress={() => void add()} />
        <Button kind="soft" label={t("moreOptions")} onPress={more} />
      </View>
    </Sheet>
  );
}
