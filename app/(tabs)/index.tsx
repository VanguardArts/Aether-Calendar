import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { AgendaView } from "@/components/AgendaView";
import { CalendarToggles } from "@/components/CalendarToggles";
import { IconButton, SegmentedControl, useBottomInset, useTopInset } from "@/components/common";
import { MonthView } from "@/components/MonthView";
import { QuickAddSheet } from "@/components/QuickAddSheet";
import { askScope } from "@/components/scope";
import { TimeGrid } from "@/components/TimeGrid";
import { Button, Hint, Sheet, useAsk } from "@/components/ui";
import { useCalendar, useEvents } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import type { AetherEvent } from "@/lib/core/types";
import { localDateToWall } from "@/lib/core/tz";
import { wasDamaged } from "@/lib/data/privateStore";
import type { CalendarView } from "@/lib/data/settings";
import { addDays, addMonths, addWeeks, format, startOfDay, startOfMonth, weekDays } from "@/lib/dateUtils";
import { useT } from "@/lib/i18n";
import { editorOpens } from "@/lib/nav";

const AGENDA_DAYS = 60;

export default function CalendarScreen() {
  const colors = useColors();
  const t = useT();
  const router = useRouter();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const { failed, hasDevice, permission, ready, requestPermission, refresh, move } = useCalendar();
  const { defaultView, weekStartsOn, timeFormat, deviceNoticeDismissed, update } = useSettings();
  const { ask, dialog } = useAsk();

  const [view, setView] = useState<CalendarView>(defaultView);
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [agendaDays, setAgendaDays] = useState(AGENDA_DAYS);
  const [adding, setAdding] = useState(false);
  const [choosing, setChoosing] = useState(false);

  // From a widget, a reminder or the search: ?date=YYYY-MM-DD. The parameter
  // is cleared afterwards, so that opening the same day twice works.
  const { date } = useLocalSearchParams<{ date?: string }>();
  useEffect(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
    if (!date) return;
    if (m) {
      setCursor(new Date(+m[1], +m[2] - 1, +m[3]));
      setView("day");
    }
    router.setParams({ date: "" });
  }, [date, router]);

  // A little more than what is visible, so the next page is already there.
  const [from, to] = useMemo(() => {
    if (view === "month") return [addDays(addMonths(startOfMonth(cursor), -1), -7), addDays(addMonths(startOfMonth(cursor), 2), 14)];
    if (view === "agenda") return [cursor, addDays(cursor, agendaDays)];
    const days = weekDays(cursor, weekStartsOn);
    return [addDays(days[0], -7), addDays(days[6], 8)];
  }, [view, cursor, agendaDays, weekStartsOn]);
  const { events, loaded, failed: eventsFailed } = useEvents(from, to);

  const step = useCallback((dir: 1 | -1) => {
    setCursor((c) => (view === "month" ? addMonths(c, dir) : view === "week" ? addWeeks(c, dir) : view === "day" ? addDays(c, dir) : addMonths(c, dir)));
  }, [view]);

  const days = useMemo(() => (view === "week" ? weekDays(cursor, weekStartsOn) : [cursor]), [view, cursor, weekStartsOn]);
  const title = view === "month" ? format(cursor, "LLLL yyyy")
    : view === "week" ? `${format(days[0], "d MMM")} – ${format(days[6], "d MMM")}`
    : format(cursor, "EEE d MMM yyyy");

  const open = (event: AetherEvent) => {
    editorOpens({ event });
    router.push("/details");
  };
  const createAt = (d: Date) => {
    editorOpens({ draft: { start: localDateToWall(d) } });
    router.push("/event");
  };
  const onMove = async (e: AetherEvent, deltaMs: number) => {
    const scope = await askScope(ask, e, "edit");
    if (scope) move(e, deltaMs, scope);
  };
  const showNotice = hasDevice && ready && permission !== "granted" && !deviceNoticeDismissed;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <View style={styles.headerTop}>
          <Text style={[styles.kicker, { color: colors.primary }]}>AETHER</Text>
          <View style={styles.headerActions}>
            <IconButton name="layers" size={18} label={t("calendars")} onPress={() => setChoosing(true)} />
            <Pressable onPress={() => setCursor(startOfDay(new Date()))} accessibilityRole="button" style={[styles.today, { borderColor: colors.border }]}>
              <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>{t("today")}</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.headerTop}>
          <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>{title}</Text>
          <View style={styles.headerActions}>
            <IconButton name="chevron-left" size={18} label={t("previous")} onPress={() => step(-1)} bg={colors.secondary} />
            <IconButton name="chevron-right" size={18} label={t("next")} onPress={() => step(1)} bg={colors.secondary} />
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <SegmentedControl<CalendarView>
            value={view}
            onChange={setView}
            options={(["month", "week", "day", "agenda"] as const).map((value) => ({ value, label: t(value) }))}
          />
        </View>
        {wasDamaged() ? <Hint error>{t("damaged")}</Hint> : null}
        {failed || eventsFailed ? (
          <View style={styles.failed}>
            <Hint error>{t("loadFailed")}</Hint>
            <Button kind="plain" label={t("tryAgain")} onPress={refresh} />
          </View>
        ) : null}
        {showNotice ? (
          <View style={[styles.notice, { backgroundColor: colors.card }]}>
            <Text style={[styles.noticeTitle, { color: colors.foreground }]}>{t("deviceAccess")}</Text>
            <Hint>{t("deviceAccessSub")}</Hint>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button
                label={permission === "denied" ? t("openSettings") : t("allow")}
                onPress={() => void (permission === "denied" ? Linking.openSettings() : requestPermission())}
              />
              <Button kind="plain" label={t("notNow")} onPress={() => void update({ deviceNoticeDismissed: true })} />
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        {view === "month" ? (
          <View style={{ flex: 1, paddingBottom: bottomInset + 56 }}>
            <MonthView
              month={cursor}
              events={events}
              weekStartsOn={weekStartsOn}
              selectedDay={cursor}
              onSelectDay={(day) => {
                setCursor(day);
                setView("day");
              }}
              onSwipe={step}
            />
          </View>
        ) : view === "agenda" ? (
          <AgendaView from={cursor} days={agendaDays} events={events} loaded={loaded} onPressEvent={open} onMore={() => setAgendaDays((n) => n + AGENDA_DAYS)} />
        ) : (
          <TimeGrid days={days} events={events} timeFormat={timeFormat} onPressEvent={open} onCreateAt={createAt} onMove={(e, ms) => void onMove(e, ms)} onSwipe={step} />
        )}
      </View>

      <Pressable
        onPress={() => setAdding(true)}
        accessibilityRole="button"
        accessibilityLabel={t("newEvent")}
        style={({ pressed }) => [styles.fab, { backgroundColor: colors.primary, bottom: bottomInset + 72, opacity: pressed ? 0.85 : 1 }]}
      >
        <Feather name="plus" size={26} color={colors.primaryForeground} />
      </Pressable>
      <QuickAddSheet visible={adding} day={cursor} onClose={() => setAdding(false)} />
      <Sheet visible={choosing} title={t("calendars")} onClose={() => setChoosing(false)}>
        <CalendarToggles />
      </Sheet>
      {dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 18, paddingBottom: 10 },
  headerTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  kicker: { fontFamily: "Inter_700Bold", fontSize: 11, letterSpacing: 2 },
  title: { fontFamily: "Inter_700Bold", fontSize: 22, flexShrink: 1 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 5 },
  today: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  failed: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  notice: { borderRadius: 16, padding: 14, marginTop: 12 },
  noticeTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  body: { flex: 1, paddingHorizontal: 12 },
  fab: {
    position: "absolute", right: 20, width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
});
