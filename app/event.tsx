import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, ColorSwatch, IconButton } from "@/components/common";
import { DateTimePickerSheet } from "@/components/DateTimePickerSheet";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ReminderPicker } from "@/components/ReminderPicker";
import { RepeatPicker } from "@/components/RepeatPicker";
import { askScope } from "@/components/scope";
import { TimeZoneSheet, zoneLabel } from "@/components/TimeZoneSheet";
import { Button, Hint, Label, Row, Toggle, useAsk } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { sameRule } from "@/lib/core/rrule";
import type { EventDraft, Scope } from "@/lib/core/types";
import { addDaysToDay, deviceTimeZone, localDateToWall, wallToLocalDate } from "@/lib/core/tz";
import { getDetails } from "@/lib/data/repository";
import { addDays, format, formatTime, nextHour } from "@/lib/dateUtils";
import { draftFromEvent, setAllDay, setEnd, setStart, wallFromDate } from "@/lib/draft";
import { EVENT_COLORS } from "@/lib/eventColors";
import { useT } from "@/lib/i18n";
import { editorInput } from "@/lib/nav";
import { pickCalendar } from "@/lib/pickCalendar";
import { shareEvent } from "@/lib/shareEvent";

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

export default function EventEditor() {
  const colors = useColors();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { calendars, save, remove } = useCalendar();
  const settings = useSettings();
  const { ask, dialog } = useAsk();
  const [{ event, draft: prefill, fromDetails }] = useState(editorInput);

  const [initial, setInitial] = useState<EventDraft>(() => {
    if (event) return draftFromEvent(event);
    const start = localDateToWall(nextHour(new Date()));
    const base: EventDraft = {
      calendarId: pickCalendar(calendars, settings.defaultCalendar), title: "", allDay: false, start, end: start, timeZone: deviceTimeZone(), rrule: null,
      reminders: settings.defaultReminder === null ? [] : [settings.defaultReminder], attendees: [], color: null, ...prefill,
    };
    if (!prefill?.end) base.end = localDateToWall(new Date(wallToLocalDate(base.start).getTime() + 3600000));
    if (base.allDay && !prefill?.reminders) base.reminders = [];
    return base;
  });
  const [d, setD] = useState(initial);
  const [loaded, setLoaded] = useState(!event);
  const [organizer, setOrganizer] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<"start" | "end" | "zone" | null>(null);
  const [guest, setGuest] = useState("");

  // The guests and the rule of the whole series are read separately. Saving
  // waits for them, so that nothing is ever overwritten with a blank.
  useEffect(() => {
    if (!event) return;
    getDetails(event).then(
      (x) => {
        const more = { attendees: x.attendees, rrule: x.rrule };
        setInitial((i) => ({ ...i, ...more }));
        setD((v) => ({ ...v, ...more }));
        setOrganizer(x.organizer);
        setLoaded(true);
      },
      () => setError(t("loadFailed")),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);

  const readOnly = !!event?.readOnly;
  const set = (patch: Partial<EventDraft>) => {
    setError(null);
    setD((v) => ({ ...v, ...patch }));
  };
  const calendar = calendars.find((c) => c.id === d.calendarId);
  const choices = calendars.filter(
    (c) =>
      c.id === d.calendarId ||
      (c.allowsModifications && c.supportsEvents !== false &&
        // A series cannot move between the phone and Aether without losing its changed dates.
        (!event?.recurring || (c.kind === "device") === event.calendarId.startsWith("device:"))),
  );
  const dirty = useMemo(() => JSON.stringify(d) !== JSON.stringify(initial), [d, initial]);

  const close = async () => {
    if (dirty && !readOnly) {
      const r = await ask({ title: t("discardTitle"), options: [{ label: t("discard"), value: "yes", destructive: true }] });
      if (r !== "yes") return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => (void close(), true));
    return () => sub.remove();
  });

  /** Afterwards the details page would show the old version, so it closes too. */
  const leave = () => {
    if (fromDetails) router.dismiss(2);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const onSave = async () => {
    if (!d.title.trim()) return setError(t("titleRequired"));
    const pending = guest.trim();
    if (pending && !EMAIL.test(pending)) return setError(t("invalidEmail"));
    const draft: EventDraft = {
      ...d, title: d.title.trim(), notes: d.notes?.trim() || undefined, location: d.location?.trim() || undefined,
      attendees: pending ? [...d.attendees, { email: pending }] : d.attendees,
    };
    let scope: Scope | null = "all";
    if (event) {
      const moved = draft.calendarId !== event.calendarId;
      const wholeOnly = moved || !sameRule(draft.rrule, initial.rrule);
      scope = await askScope(ask, event, "edit", moved ? ["all"] : wholeOnly ? ["future", "all"] : undefined);
      if (!scope) return;
    }
    setSaving(true);
    try {
      await save(event ?? null, draft, scope);
      leave();
    } catch (e) {
      console.warn("Could not save the event", e);
      setError(t("saveFailed"));
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!event) return;
    const scope = await askScope(ask, event, "delete");
    if (!scope) return;
    remove(event, scope);
    leave();
  };

  const share = async () => {
    try {
      await shareEvent(event?.id, d);
    } catch (e) {
      console.warn("Could not share", e);
      setError(t("saveFailed"));
    }
  };

  const addGuest = () => {
    const email = guest.trim();
    if (!email) return;
    if (!EMAIL.test(email)) return setError(t("invalidEmail"));
    if (!d.attendees.some((a) => a.email.toLowerCase() === email.toLowerCase())) set({ attendees: [...d.attendees, { email }] });
    setGuest("");
  };

  const when = (wall: string, end = false) => {
    const date = wallToLocalDate(d.allDay && end ? addDaysToDay(wall, -1) : wall);
    return `${format(date, "EEE d MMM yyyy")}${d.allDay ? "" : ` · ${formatTime(date, settings.timeFormat)}`}`;
  };
  const guestNote = calendar?.kind === "private" ? "guestsPrivate" : calendar?.kind === "device" && Platform.OS === "ios" ? "guestsIos" : "guestsServer";
  const canInvite = !readOnly && guestNote !== "guestsIos";
  const listed = !!organizer && d.attendees.some((a) => a.email.toLowerCase() === organizer.toLowerCase());
  const pickedEnd = picker === "end";

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: Platform.OS === "ios" ? 12 : insets.top }]}>
      <View style={[styles.header, { borderColor: colors.border }]}>
        <Pressable onPress={() => void close()} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.headerButton, { color: colors.mutedForeground }]}>{readOnly ? t("close") : t("cancel")}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.foreground }]}>{readOnly ? t("event") : event ? t("editEvent") : t("newEvent")}</Text>
        {readOnly ? <View style={{ width: 50 }} /> : (
          <Pressable onPress={() => void onSave()} hitSlop={8} disabled={saving || !loaded} accessibilityRole="button" accessibilityState={{ disabled: saving || !loaded }}>
            <Text style={[styles.headerButton, { color: colors.primary, opacity: saving || !loaded ? 0.5 : 1 }]}>{t("save")}</Text>
          </Pressable>
        )}
      </View>

      <KeyboardAwareScrollViewCompat bottomOffset={20} contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40, width: "100%", maxWidth: 680, alignSelf: "center" }}>
        {error ? <Hint error>{error}</Hint> : null}
        {readOnly ? <Hint>{t("readOnlyEvent")}</Hint> : null}
        <View pointerEvents={readOnly ? "none" : "auto"}>
          <TextInput
            value={d.title}
            onChangeText={(title) => set({ title })}
            autoFocus={!event && !prefill?.title}
            editable={!readOnly}
            accessibilityLabel={t("eventTitle")}
            placeholder={t("eventTitle")}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.title, { color: colors.foreground, borderColor: colors.border }]}
          />
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Row first label={t("allDay")}>
              <Toggle label={t("allDay")} value={d.allDay} onChange={(v) => setD((x) => ({ ...setAllDay(x, v, nextHour(new Date()).getHours()), reminders: v === x.allDay ? x.reminders : [] }))} />
            </Row>
            <Row label={t("starts")} value={when(d.start)} onPress={() => setPicker("start")} />
            <Row label={t("ends")} value={when(d.end, true)} onPress={() => setPicker("end")} />
            {d.allDay ? null : (
              <Row label={t("timeZone")} value={`${(d.timeZone ?? deviceTimeZone()).split("/").pop()!.replace(/_/g, " ")} · ${zoneLabel(d.timeZone ?? deviceTimeZone())}`} onPress={() => setPicker("zone")} />
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, marginTop: 14 }]}>
            <View style={styles.inputRow}>
              <Feather name="map-pin" size={18} color={colors.mutedForeground} />
              <TextInput editable={!readOnly} value={d.location ?? ""} onChangeText={(location) => set({ location })} accessibilityLabel={t("location")} placeholder={t("location")} placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground }]} />
            </View>
            <View style={[styles.inputRow, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: "flex-start" }]}>
              <Feather name="align-left" size={18} color={colors.mutedForeground} style={{ marginTop: 2 }} />
              <TextInput editable={!readOnly} value={d.notes ?? ""} onChangeText={(notes) => set({ notes })} accessibilityLabel={t("notes")} placeholder={t("notes")} placeholderTextColor={colors.mutedForeground} multiline style={[styles.input, { color: colors.foreground, minHeight: 60, textAlignVertical: "top" }]} />
            </View>
          </View>

          <Label>{t("calendar")}</Label>
          <View style={styles.wrap}>
            {choices.map((c) => <Chip key={c.id} label={c.title} dotColor={c.color} selected={d.calendarId === c.id} onPress={() => set({ calendarId: c.id })} />)}
          </View>

          <Label>{t("repeat")}</Label>
          <RepeatPicker value={d.rrule} start={d.start} timeZone={d.timeZone} onChange={(rrule) => set({ rrule })} />

          <Label>{t("reminders")}</Label>
          <ReminderPicker value={d.reminders} allDay={d.allDay} onChange={(reminders) => set({ reminders })} />

          <Label>{t("color")}</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 2 }}>
            <ColorSwatch color={calendar?.color ?? colors.primary} label={t("calendarColor")} selected={!d.color} onPress={() => set({ color: null })} />
            {EVENT_COLORS.map((c) => <ColorSwatch key={c.value} color={c.value} label={c.name} selected={d.color?.toUpperCase() === c.value} onPress={() => set({ color: c.value })} />)}
          </ScrollView>

          <Label>{t("guests")}</Label>
          {organizer || d.attendees.length ? (
            <View style={[styles.card, { backgroundColor: colors.card, marginBottom: 10 }]}>
              {organizer && !listed ? <Row first label={organizer} value="★" /> : null}
              {d.attendees.map((a, i) => (
                <Row key={a.email} first={(!organizer || listed) && i === 0} label={a.name || a.email} sub={t(a.status ?? "pending")}>
                  {canInvite ? <IconButton name="x" size={16} label={`${t("remove")} ${a.email}`} onPress={() => set({ attendees: d.attendees.filter((x) => x !== a) })} /> : null}
                </Row>
              ))}
            </View>
          ) : null}
          {canInvite ? (
            <View style={[styles.card, styles.inputRow, { backgroundColor: colors.card }]}>
              <Feather name="user-plus" size={18} color={colors.mutedForeground} />
              <TextInput value={guest} onChangeText={(v) => (setError(null), setGuest(v))} onSubmitEditing={addGuest} accessibilityLabel={t("guestEmail")} placeholder={t("guestEmail")} placeholderTextColor={colors.mutedForeground} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={[styles.input, { color: colors.foreground }]} />
              <IconButton name="plus" size={16} label={t("add")} onPress={addGuest} />
            </View>
          ) : null}
          {d.attendees.length || guest ? <Hint>{t(guestNote)}</Hint> : null}
        </View>

        <View style={{ marginTop: 26, gap: 10 }}>
          <Button kind="soft" icon="share-2" label={t("share")} onPress={() => void share()} />
          {event && !readOnly ? <Button kind="danger" icon="trash-2" label={t("delete")} onPress={() => void onDelete()} /> : null}
        </View>
      </KeyboardAwareScrollViewCompat>

      <DateTimePickerSheet
        visible={picker === "start" || pickedEnd}
        value={wallToLocalDate(pickedEnd ? (d.allDay ? addDaysToDay(d.end, -1) : d.end) : d.start)}
        showTime={!d.allDay}
        timeFormat={settings.timeFormat}
        weekStartsOn={settings.weekStartsOn}
        title={pickedEnd ? t("ends") : t("starts")}
        onChange={(date) => setD((x) => (pickedEnd ? setEnd(x, wallFromDate(x.allDay ? addDays(date, 1) : date, x.allDay)) : setStart(x, wallFromDate(date, x.allDay))))}
        onClose={() => setPicker(null)}
      />
      <TimeZoneSheet visible={picker === "zone"} value={d.timeZone ?? deviceTimeZone()} onChange={(timeZone) => set({ timeZone })} onClose={() => setPicker(null)} />
      {dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  headerTitle: { fontFamily: "Inter_700Bold", fontSize: 17 },
  title: { fontFamily: "Inter_700Bold", fontSize: 22, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 18 },
  card: { borderRadius: 16, overflow: "hidden" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  input: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, padding: 0 },
});
