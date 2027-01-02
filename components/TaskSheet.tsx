import React, { useEffect, useState } from "react";
import { View } from "react-native";

import { Chip } from "@/components/common";
import { DateTimePickerSheet } from "@/components/DateTimePickerSheet";
import { RepeatPicker } from "@/components/RepeatPicker";
import { Button, Field, Hint, Label, Row, Sheet, Toggle } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { shiftRule } from "@/lib/core/series";
import type { AetherTask, TaskDraft } from "@/lib/core/types";
import { localDateToWall, localDay, wallToLocalDate } from "@/lib/core/tz";
import { format, formatTime, nextHour } from "@/lib/dateUtils";
import { useT } from "@/lib/i18n";

const PRIORITIES = ["none", "low", "medium", "high"] as const;

export function TaskSheet({ visible, task, onClose }: { visible: boolean; task: AetherTask | null; onClose: () => void }) {
  const t = useT();
  const { calendars, saveTask, removeTask } = useCalendar();
  const { timeFormat, weekStartsOn } = useSettings();
  const lists = calendars.filter((c) => c.supportsTasks && c.allowsModifications);
  const [d, setD] = useState<TaskDraft>({ calendarId: "", title: "", priority: 0 });
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setPicking(false);
    if (task) {
      const { id: _id, ...rest } = task;
      setD(rest);
    } else setD({ calendarId: lists[0]?.id ?? "private:aether", title: "", priority: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, task]);

  const set = (p: Partial<TaskDraft>) => {
    setError(null);
    setD((x) => ({ ...x, ...p }));
  };
  /** A weekly task moved from Monday to Tuesday repeats on Tuesdays from then on. */
  const setDue = (due: string) => set({ due, rrule: d.rrule && d.due ? shiftRule(d.rrule, d.due, due) : d.rrule });
  const timed = !!d.due?.includes("T");
  const save = async () => {
    if (!d.title.trim()) return setError(t("titleRequired"));
    try {
      await saveTask(task?.id ?? null, { ...d, title: d.title.trim(), notes: d.notes?.trim() || undefined });
      onClose();
    } catch (e) {
      console.warn("Could not save the task", e);
      setError(t("saveFailed"));
    }
  };
  const due = d.due ? wallToLocalDate(d.due) : null;
  return (
    <>
      <Sheet visible={visible && !picking} title={task ? t("editTask") : t("newTask")} onClose={onClose} action={{ label: t("save"), onPress: () => void save() }}>
        {error ? <Hint error>{error}</Hint> : null}
        <Field label={t("taskTitle")} value={d.title} onChangeText={(title) => set({ title })} autoFocus={!task} returnKeyType="done" onSubmitEditing={() => void save()} />
        <Field label={t("notes")} value={d.notes ?? ""} onChangeText={(notes) => set({ notes })} multiline style={{ minHeight: 64, textAlignVertical: "top" }} />
        <Row first label={t("due")} value={due ? `${format(due, "EEE d MMM yyyy")}${timed ? ` · ${formatTime(due, timeFormat)}` : ""}` : t("noDue")} onPress={() => (d.due ? null : set({ due: localDay(new Date()) }), setPicking(true))} />
        {d.due ? (
          <>
            <Row label={t("dueTime")}>
              <Toggle label={t("dueTime")} value={timed} onChange={(v) => set({ due: v ? `${d.due!.slice(0, 10)}T${localDateToWall(nextHour(new Date())).slice(11)}` : d.due!.slice(0, 10) })} />
            </Row>
            <Row label={t("noDue")} onPress={() => set({ due: undefined, rrule: null })} />
            <Label>{t("repeat")}</Label>
            <RepeatPicker value={d.rrule ?? null} start={d.due} timeZone={null} onChange={(rrule) => set({ rrule })} />
          </>
        ) : null}
        <Label>{t("priority")}</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {PRIORITIES.map((p, i) => <Chip key={p} label={t(p)} selected={d.priority === i} onPress={() => set({ priority: i as 0 | 1 | 2 | 3 })} />)}
        </View>
        {lists.length > 1 ? (
          <>
            <Label>{t("calendar")}</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {lists.map((c) => <Chip key={c.id} label={c.title} dotColor={c.color} selected={d.calendarId === c.id} onPress={() => set({ calendarId: c.id })} />)}
            </View>
          </>
        ) : null}
        {task ? <View style={{ marginTop: 22 }}><Button kind="danger" icon="trash-2" label={t("delete")} onPress={() => (removeTask(task), onClose())} /></View> : null}
      </Sheet>
      <DateTimePickerSheet
        visible={visible && picking}
        value={due ?? new Date()}
        showTime={timed}
        timeFormat={timeFormat}
        weekStartsOn={weekStartsOn}
        title={t("due")}
        onChange={(x) => setDue(timed ? localDateToWall(x) : localDay(x))}
        onClose={() => setPicking(false)}
      />
    </>
  );
}
