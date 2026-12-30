import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, ColorSwatch } from "@/components/common";
import { DateTimePickerSheet } from "@/components/DateTimePickerSheet";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import type { RecurrenceRule } from "@/lib/calendar/types";
import {
  addDays,
  format,
  formatTimeDate,
  parseISO,
  setHours,
  setMinutes,
  startOfDay,
} from "@/lib/dateUtils";
import { EVENT_COLORS } from "@/lib/eventColors";

const RECURRENCE_OPTIONS: { label: string; value: RecurrenceRule }[] = [
  { label: "Once", value: "none" },
  { label: "Daily", value: "daily" },
  { label: "Weekly", value: "weekly" },
  { label: "Monthly", value: "monthly" },
  { label: "Yearly", value: "yearly" },
];

function roundToNextHour(base: Date): Date {
  return setMinutes(setHours(base, base.getHours() + 1), 0);
}

export default function EventEditor() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const { calendars, createEvent, updateEvent, deleteEvent, getEventById } =
    useCalendar();
  const { timeFormat, weekStartsOn } = useSettings();

  const existing = params.id ? getEventById(params.id) : undefined;
  const isEditing = !!existing;

  const initialStart = useMemo(() => {
    if (existing) return parseISO(existing.startDate);
    if (params.date) return roundToNextHour(parseISO(params.date));
    return roundToNextHour(new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [title, setTitle] = useState(existing?.title ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [location, setLocation] = useState(existing?.location ?? "");
  const [allDay, setAllDay] = useState(existing?.allDay ?? false);
  const [start, setStart] = useState<Date>(initialStart);
  const [end, setEnd] = useState<Date>(
    existing ? parseISO(existing.endDate) : setHours(initialStart, initialStart.getHours() + 1),
  );
  const [calendarId, setCalendarId] = useState(
    existing?.calendarId ?? calendars[0]?.id ?? "personal",
  );
  const [color, setColor] = useState(existing?.color ?? EVENT_COLORS[0].value);
  const [recurrence, setRecurrence] = useState<RecurrenceRule>(
    existing?.recurrence ?? "none",
  );
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<"start" | "end" | null>(null);

  const updateStart = (date: Date) => {
    setStart(date);
    if (date >= end) setEnd(setHours(date, date.getHours() + 1));
  };

  const updateEnd = (date: Date) => {
    setEnd(date < start ? setHours(start, start.getHours() + 1) : date);
  };

  const onSave = async () => {
    if (!title.trim()) {
      Alert.alert("Title required", "Please give your event a title.");
      return;
    }
    setSaving(true);
    try {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      const input = {
        title: title.trim(),
        notes: notes.trim() || undefined,
        location: location.trim() || undefined,
        startDate: allDay ? startOfDay(start) : start,
        endDate: allDay ? startOfDay(addDays(start, 1)) : end,
        allDay,
        calendarId,
        color,
        recurrence,
      };
      if (isEditing && existing) await updateEvent(existing.id, input);
      else await createEvent(input);
      router.back();
    } catch (err) {
      Alert.alert("Couldn't save", "Something went wrong saving this event.");
      console.warn(err);
    } finally {
      setSaving(false);
    }
  };

  const onDelete = () => {
    if (!existing) return;
    Alert.alert("Delete event", `Remove "${existing.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteEvent(existing.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={[styles.headerBtn, { color: colors.mutedForeground }]}>
            Cancel
          </Text>
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>
          {isEditing ? "Edit Event" : "New Event"}
        </Text>
        <Pressable onPress={onSave} hitSlop={8} disabled={saving}>
          <Text style={[styles.headerBtn, { color: colors.primary, opacity: saving ? 0.5 : 1 }]}>
            Save
          </Text>
        </Pressable>
      </View>

      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Event title"
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.titleInput,
            { color: colors.foreground, borderColor: colors.border },
          ]}
        />

        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.cardRow}>
            <View style={styles.rowLeft}>
              <Feather name="clock" size={18} color={colors.mutedForeground} />
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>
                All-day
              </Text>
            </View>
            <Switch
              value={allDay}
              onValueChange={setAllDay}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            onPress={() => setPicker("start")}
            style={[styles.cardRow, styles.cardDivider, { borderColor: colors.border }]}
          >
            <Text style={[styles.rowLabel, { color: colors.foreground }]}>Starts</Text>
            <Text style={[styles.rowValue, { color: colors.primary }]}>
              {format(start, "EEE, MMM d")}
              {!allDay ? ` · ${formatTimeDate(start, timeFormat)}` : ""}
            </Text>
          </Pressable>

          {!allDay ? (
            <Pressable
              onPress={() => setPicker("end")}
              style={[styles.cardRow, styles.cardDivider, { borderColor: colors.border }]}
            >
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Ends</Text>
              <Text style={[styles.rowValue, { color: colors.primary }]}>
                {format(end, "EEE, MMM d")} · {formatTimeDate(end, timeFormat)}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
          Calendar
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingVertical: 2 }}
        >
          {calendars.map((c) => (
            <Chip
              key={c.id}
              label={c.title}
              dotColor={c.color}
              selected={calendarId === c.id}
              onPress={() => setCalendarId(c.id)}
            />
          ))}
        </ScrollView>

        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Color</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingVertical: 2 }}
        >
          {EVENT_COLORS.map((c) => (
            <ColorSwatch
              key={c.value}
              color={c.value}
              selected={color === c.value}
              onPress={() => setColor(c.value)}
            />
          ))}
        </ScrollView>

        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
          Repeat
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingVertical: 2 }}
        >
          {RECURRENCE_OPTIONS.map((r) => (
            <Chip
              key={r.value}
              label={r.label}
              selected={recurrence === r.value}
              onPress={() => setRecurrence(r.value)}
            />
          ))}
        </ScrollView>

        <View style={[styles.card, { backgroundColor: colors.card, marginTop: 18 }]}>
          <View style={styles.inputRow}>
            <Feather name="map-pin" size={18} color={colors.mutedForeground} />
            <TextInput
              value={location}
              onChangeText={setLocation}
              placeholder="Location"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.inlineInput, { color: colors.foreground }]}
            />
          </View>
          <View
            style={[
              styles.inputRow,
              styles.cardDivider,
              { borderColor: colors.border, alignItems: "flex-start" },
            ]}
          >
            <Feather name="align-left" size={18} color={colors.mutedForeground} style={{ marginTop: 2 }} />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes"
              placeholderTextColor={colors.mutedForeground}
              multiline
              style={[styles.inlineInput, { color: colors.foreground, minHeight: 60, textAlignVertical: "top" }]}
            />
          </View>
        </View>

        {isEditing ? (
          <Pressable
            onPress={onDelete}
            style={[styles.deleteBtn, { borderColor: colors.destructive }]}
          >
            <Feather name="trash-2" size={18} color={colors.destructive} />
            <Text style={[styles.deleteText, { color: colors.destructive }]}>
              Delete event
            </Text>
          </Pressable>
        ) : null}
      </KeyboardAwareScrollView>

      <DateTimePickerSheet
        visible={picker !== null}
        value={picker === "end" ? end : start}
        showTime={!allDay}
        timeFormat={timeFormat}
        weekStartsOn={weekStartsOn}
        title={picker === "end" ? "End" : "Start"}
        onChange={picker === "end" ? updateEnd : updateStart}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  headerTitle: { fontFamily: "Inter_700Bold", fontSize: 17 },
  titleInput: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 18,
  },
  card: { borderRadius: 16, overflow: "hidden" },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  cardDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowLabel: { fontFamily: "Inter_500Medium", fontSize: 15 },
  rowValue: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  fieldLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 20,
    marginBottom: 10,
    marginLeft: 2,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  inlineInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, padding: 0 },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 26,
  },
  deleteText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
