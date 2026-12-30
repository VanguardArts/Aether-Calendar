import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";

import { EmptyState, useBottomInset, useTopInset } from "@/components/common";
import { TaskSheet } from "@/components/TaskSheet";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { useNow } from "@/hooks/useNow";
import type { AetherTask } from "@/lib/core/types";
import { localDateToWall, localDay, wallToLocalDate } from "@/lib/core/tz";
import { format, formatTime } from "@/lib/dateUtils";
import { useT } from "@/lib/i18n";

export default function TasksScreen() {
  const colors = useColors();
  const t = useT();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const now = useNow();
  const { calendars, tasks, saveTask, notify } = useCalendar();
  const { timeFormat } = useSettings();
  const [editing, setEditing] = useState<{ task: AetherTask | null } | null>(null);
  const [last, setLast] = useState<AetherTask | null>(null);

  const today = localDay(now), wall = localDateToWall(now);
  const sections = useMemo(() => {
    const open = tasks.filter((x) => !x.completedAt).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9") || b.priority - a.priority || a.title.localeCompare(b.title));
    const late = (x: AetherTask) => !!x.due && (x.due.includes("T") ? x.due < wall : x.due < today);
    const is = (f: (x: AetherTask) => boolean) => open.filter((x) => !late(x) && f(x));
    return [
      { title: t("overdue"), data: open.filter(late) },
      { title: t("today"), data: is((x) => x.due?.slice(0, 10) === today) },
      { title: t("upcoming"), data: is((x) => !!x.due && x.due.slice(0, 10) > today) },
      { title: t("noDue"), data: is((x) => !x.due) },
      { title: t("completed"), data: tasks.filter((x) => x.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)).slice(0, 50) },
    ].filter((s) => s.data.length);
  }, [tasks, today, wall, t]);

  const toggle = ({ id, ...rest }: AetherTask) =>
    saveTask(id, { ...rest, completedAt: rest.completedAt ? undefined : new Date().toISOString() }).catch(() => notify(t("saveFailed")));

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <SectionList
        initialNumToRender={24}
        sections={sections}
        keyExtractor={(x) => x.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingTop: topInset + 8, paddingHorizontal: 18, paddingBottom: bottomInset + 150 }}
        ListHeaderComponent={<Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{t("tasks")}</Text>}
        ListEmptyComponent={<EmptyState icon="check-circle" title={t("noTasks")} subtitle={t("noTasksSub")} />}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={[styles.section, { color: section.title === t("overdue") ? colors.destructive : colors.mutedForeground }]}>{section.title}</Text>}
        renderItem={({ item }) => {
          const done = !!item.completedAt;
          const cal = calendars.find((c) => c.id === item.calendarId);
          const due = item.due ? wallToLocalDate(item.due) : null;
          const sub = [due && `${format(due, "EEE d MMM")}${item.due!.includes("T") ? ` ${formatTime(due, timeFormat)}` : ""}`, item.priority ? t((["none", "low", "medium", "high"] as const)[item.priority]) : null, calendars.length > 1 ? cal?.title : null].filter(Boolean).join(" · ");
          return (
            <View style={[styles.row, { backgroundColor: colors.card }]}>
              <Pressable
                onPress={() => void toggle(item)}
                disabled={cal && !cal.allowsModifications}
                hitSlop={10}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={`${t(done ? "markNotDone" : "markDone")}: ${item.title}`}
              >
                <Feather name={done ? "check-circle" : "circle"} size={23} color={done ? colors.accent : item.priority === 3 ? colors.destructive : colors.mutedForeground} />
              </Pressable>
              <Pressable onPress={() => (setLast(item), setEditing({ task: item }))} accessibilityRole="button" style={{ flex: 1 }}>
                <Text style={[styles.task, { color: done ? colors.mutedForeground : colors.foreground, textDecorationLine: done ? "line-through" : "none" }]}>{item.title}</Text>
                {sub ? <Text style={[styles.sub, { color: colors.mutedForeground }]}>{sub}</Text> : null}
              </Pressable>
            </View>
          );
        }}
      />
      <Pressable
        onPress={() => (setLast(null), setEditing({ task: null }))}
        accessibilityRole="button"
        accessibilityLabel={t("newTask")}
        style={({ pressed }) => [styles.fab, { backgroundColor: colors.primary, bottom: bottomInset + 72, opacity: pressed ? 0.85 : 1 }]}
      >
        <Feather name="plus" size={26} color={colors.primaryForeground} />
      </Pressable>
      <TaskSheet visible={!!editing} task={editing ? editing.task : last} onClose={() => setEditing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, marginBottom: 8 },
  section: { fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 16, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 14, padding: 14, marginBottom: 8 },
  task: { fontFamily: "Inter_500Medium", fontSize: 15 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 3 },
  fab: { position: "absolute", right: 20, width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", elevation: 8 },
});
