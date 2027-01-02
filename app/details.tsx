import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/common";
import { reminderLabel } from "@/components/ReminderPicker";
import { askScope } from "@/components/scope";
import { zoneLabel } from "@/components/TimeZoneSheet";
import { Button, Hint, Label, Row, useAsk } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { callLink, isWebLink, linkify, plainText } from "@/lib/core/links";
import type { Attendee, Reply } from "@/lib/core/types";
import { deviceTimeZone, offsetAt, utcToWall, wallToLocalDate } from "@/lib/core/tz";
import { getDetails, getEvents } from "@/lib/data/repository";
import { addDays, endMs, format, formatTime, isSameDay, startMs, type TimeFormat } from "@/lib/dateUtils";
import { draftFromEvent } from "@/lib/draft";
import { useT } from "@/lib/i18n";
import { editorInput, editorOpens } from "@/lib/nav";
import { repeatText } from "@/lib/repeatText";
import { shareEvent } from "@/lib/shareEvent";

type Icon = React.ComponentProps<typeof Feather>["name"];

function whenText(s: Date, e: Date, allDay: boolean, timeFormat: TimeFormat, allDayText: string): string {
  const day = (d: Date) => format(d, "EEE d MMM yyyy");
  const last = allDay ? addDays(e, -1) : e;
  if (allDay) return isSameDay(s, last) || last < s ? `${day(s)} · ${allDayText}` : `${day(s)} – ${day(last)}`;
  if (isSameDay(s, e)) return `${day(s)} · ${formatTime(s, timeFormat)} – ${formatTime(e, timeFormat)}`;
  return `${day(s)}, ${formatTime(s, timeFormat)} – ${day(e)}, ${formatTime(e, timeFormat)}`;
}

/** Everything about one event, with its links ready to tap. Editing is a step further. */
export default function EventDetails() {
  const colors = useColors();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { calendars, remove, reply, notify, version } = useCalendar();
  const { timeFormat } = useSettings();
  const { ask, dialog } = useAsk();
  const [event, setEvent] = useState(() => editorInput().event);
  const [answer, setAnswer] = useState<Reply | undefined>(event?.reply);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState<{ attendees: Attendee[]; organizer?: string; rrule: string | null } | null>(null);

  useEffect(() => {
    if (!event) return;
    let live = true;
    getDetails(event).then((x) => live && setMore(x), (e) => console.warn("Could not load the guests", e));
    return () => {
      live = false;
    };
  }, [event]);

  /** Answers and syncing can change the event while it is open. */
  const shown = event?.key, from = event ? startMs(event) : 0, to = event ? endMs(event) + 1 : 0;
  const reload = useCallback(async () => {
    const found = shown && (await getEvents(from, to)).find((x) => x.key === shown);
    if (!found) return;
    setEvent(found);
    setAnswer(found.reply);
  }, [shown, from, to]);
  useEffect(() => {
    reload().catch((e) => console.warn("Could not reload the event", e));
  }, [reload, version]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  // The app was restarted on this page: there is nothing to show any more.
  useEffect(() => {
    if (!event) router.replace("/");
  }, [event, router]);
  if (!event) return null;

  const open = (url: string) => void Linking.openURL(url).catch(() => notify(t("openFailed")));
  const openMap = (place: string) => {
    const q = encodeURIComponent(place);
    open(Platform.OS === "ios" ? `https://maps.apple.com/?q=${q}` : Platform.OS === "android" ? `geo:0,0?q=${q}` : `https://www.openstreetmap.org/search?query=${q}`);
  };
  const edit = () => {
    editorOpens({ event, fromDetails: true });
    router.push("/event");
  };
  const onDelete = async () => {
    const scope = await askScope(ask, event, "delete");
    if (!scope) return;
    remove(event, scope);
    close();
  };
  const onAnswer = async (next: Reply) => {
    if (busy || next === answer) return;
    const scope = event.recurring
      ? await ask<"this" | "all">({ title: t("scopeAnswer"), options: [{ value: "this", label: t("scopeThis") }, { value: "all", label: t("scopeAll") }] })
      : "all";
    if (!scope) return;
    setBusy(true);
    try {
      await reply(event, next, scope);
      setAnswer(next);
      await reload(); // the next answer must go to the row this one made
      notify(t("answerSaved"));
    } catch (e) {
      console.warn("Could not answer", e);
      notify(t("saveFailed"));
    } finally {
      setBusy(false);
    }
  };
  const share = () => shareEvent(event.id, { ...draftFromEvent(event), rrule: more?.rrule ?? event.rrule, attendees: more?.attendees ?? [] })
    .catch((e) => (console.warn("Could not share", e), notify(t("saveFailed"))));

  const s = startMs(event), e = endMs(event);
  const here = deviceTimeZone(), zone = event.timeZone;
  const elsewhere = !event.allDay && zone && offsetAt(s, zone) !== offsetAt(s, here);
  const calendar = calendars.find((c) => c.id === event.calendarId);
  const rrule = more?.rrule ?? event.rrule;
  const call = callLink(event);
  const notes = event.notes ? plainText(event.notes) : "";
  const place = event.location?.trim();
  const placeHasLink = !!place && linkify(place).some((p) => p.url && !p.url.startsWith("tel:"));
  const link = isWebLink(event.link) && event.link !== call && !notes.includes(event.link) ? event.link : undefined;
  const organizer = more?.organizer;
  const guests = more?.attendees.filter((a) => a.email.toLowerCase() !== organizer?.toLowerCase()) ?? [];

  const line = (icon: Icon, children: React.ReactNode, key: string = icon) => (
    <View key={key} style={styles.line}>
      <Feather name={icon} size={18} color={colors.mutedForeground} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
  const body = [styles.text, { color: colors.foreground }];
  const linked = (text: string) => (
    <Text selectable style={body}>
      {linkify(text).map((p, i) => p.url
        ? <Text key={i} accessibilityRole="link" onPress={() => open(p.url!)} style={{ color: colors.primary, textDecorationLine: "underline" }}>{p.text}</Text>
        : p.text)}
    </Text>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: Platform.OS === "ios" ? 12 : insets.top }]}>
      <View style={[styles.header, { borderColor: colors.border }]}>
        <Pressable onPress={close} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.headerButton, { color: colors.mutedForeground }]}>{t("close")}</Text>
        </Pressable>
        {event.readOnly ? null : (
          <Pressable onPress={edit} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.headerButton, { color: colors.primary }]}>{t("edit")}</Text>
          </Pressable>
        )}
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40, width: "100%", maxWidth: 680, alignSelf: "center" }}>
        <View style={styles.titleRow}>
          <View style={[styles.stripe, { backgroundColor: event.color }]} />
          <Text accessibilityRole="header" selectable style={[styles.title, { color: colors.foreground }, answer === "declined" && styles.declined]}>{event.title || t("noTitle")}</Text>
        </View>
        {line("clock", (
          <>
            <Text selectable style={body}>{whenText(new Date(s), new Date(e), event.allDay, timeFormat, t("allDay"))}</Text>
            {elsewhere ? (
              <Hint>{`${whenText(wallToLocalDate(utcToWall(s, zone)), wallToLocalDate(utcToWall(e, zone)), false, timeFormat, "")} (${zone.split("/").pop()!.replace(/_/g, " ")}, ${zoneLabel(zone)})`}</Hint>
            ) : null}
          </>
        ))}
        {rrule ? line("repeat", <Text style={body}>{repeatText(rrule, zone)}</Text>) : null}
        {call ? <View style={{ marginVertical: 8 }}><Button icon="video" label={t("joinCall")} onPress={() => open(call)} /></View> : null}
        {place ? line("map-pin", placeHasLink ? linked(place) : (
          <Pressable onPress={() => openMap(place)} accessibilityRole="link" accessibilityHint={t("openMap")}>
            <Text style={[styles.text, { color: colors.primary, textDecorationLine: "underline" }]}>{place}</Text>
          </Pressable>
        )) : null}
        {link ? line("link", linked(link)) : null}
        {event.reminders.length ? line("bell", <Text style={body}>{[...event.reminders].sort((a, b) => a - b).map((m) => reminderLabel(m, event.allDay)).join(", ")}</Text>) : null}
        {calendar ? line("calendar", <Text style={body}>{[calendar.title, calendar.source].filter(Boolean).join(" · ")}</Text>) : null}
        {notes ? line("align-left", linked(notes)) : null}

        {answer ? (
          <>
            <Label>{t("going")}</Label>
            {event.canReply ? (
              <SegmentedControl<Reply>
                value={answer}
                onChange={(v) => void onAnswer(v)}
                options={[{ value: "accepted", label: t("answerYes") }, { value: "tentative", label: t("answerMaybe") }, { value: "declined", label: t("answerNo") }]}
              />
            ) : <Text style={body}>{t(answer)}</Text>}
          </>
        ) : null}
        {organizer || guests.length ? (
          <>
            <Label>{t("guests")}</Label>
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              {organizer ? <Row first label={organizer} sub={t("organizer")} /> : null}
              {guests.map((a, i) => <Row key={a.email} first={!organizer && i === 0} label={a.name || a.email} sub={[a.name ? a.email : null, t(a.status ?? "pending")].filter(Boolean).join(" · ")} />)}
            </View>
          </>
        ) : null}
        <View style={{ marginTop: 26, gap: 10 }}>
          <Button kind="soft" icon="share-2" label={t("share")} onPress={() => void share()} />
          {event.readOnly ? null : <Button kind="danger" icon="trash-2" label={t("delete")} onPress={() => void onDelete()} />}
        </View>
      </ScrollView>
      {dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  titleRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  stripe: { width: 5, borderRadius: 3 },
  title: { flex: 1, fontFamily: "Inter_700Bold", fontSize: 22, lineHeight: 29 },
  declined: { textDecorationLine: "line-through", opacity: 0.6 },
  line: { flexDirection: "row", gap: 14, paddingVertical: 9 },
  text: { fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 22 },
  card: { borderRadius: 16, overflow: "hidden" },
});
