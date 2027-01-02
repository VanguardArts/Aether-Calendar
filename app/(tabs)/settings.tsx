import { Feather } from "@expo/vector-icons";
import Constants from "expo-constants";
import React, { useEffect, useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { CalendarToggles } from "@/components/CalendarToggles";
import { Chip, SegmentedControl, useBottomInset, useTopInset } from "@/components/common";
import { authenticate } from "@/components/LockGate";
import { reminderLabel } from "@/components/ReminderPicker";
import { AccountsSection } from "@/components/settings/AccountsSection";
import { DataSection } from "@/components/settings/DataSection";
import { UpdatesSection } from "@/components/settings/UpdatesSection";
import { Hint, Row, Section, Toggle } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import type { Lang } from "@/lib/core/quickAdd";
import type { CalendarView } from "@/lib/data/settings";
import { addDays, format, startOfWeek, type TimeFormat, type WeekStart } from "@/lib/dateUtils";
import { LANGUAGES, useT } from "@/lib/i18n";
import { pickCalendar } from "@/lib/pickCalendar";
import { native } from "@/modules/aether-native";

const isNative = Platform.OS !== "web";

function Stack({ label, first, children }: { label: string; first?: boolean; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.stack, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      {children}
    </View>
  );
}
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;

export default function SettingsScreen() {
  const colors = useColors();
  const t = useT();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const { calendars, hasDevice, permission, requestPermission } = useCalendar();
  const s = useSettings();
  const [lockError, setLockError] = useState(false);
  const [allowed, setAllowed] = useState(true);
  const weekday = (n: number) => format(addDays(startOfWeek(new Date(), { weekStartsOn: 0 }), n), "EEEE");

  useEffect(() => {
    void native?.notificationsAllowed().then(setAllowed);
  }, [s.reminders]);

  // Prove that unlocking works before the lock is turned on or off.
  const setLock = async (on: boolean) => {
    setLockError(false);
    const r = await authenticate();
    if (r === "ok") await s.update({ biometricLock: on });
    else setLockError(r === "unavailable");
  };
  const setReminders = async (on: boolean) => {
    await s.update({ reminders: on });
    if (on && native) {
      await native.requestNotifications();
      setAllowed(await native.notificationsAllowed());
    }
  };
  const target = pickCalendar(calendars, s.defaultCalendar);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingTop: topInset + 8, paddingHorizontal: 18, paddingBottom: bottomInset + 110, width: "100%", maxWidth: 680, alignSelf: "center" }}
    >
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{t("settings")}</Text>
      {isNative ? null : <Hint>{t("webNotice")}</Hint>}

      <Section title={t("general")}>
        <Stack first label={t("language")}>
          <Wrap>
            <Chip label={t("systemDefault")} selected={s.language === "system"} onPress={() => void s.update({ language: "system" })} />
            {(Object.keys(LANGUAGES) as Lang[]).map((l) => <Chip key={l} label={LANGUAGES[l].name} selected={s.language === l} onPress={() => void s.update({ language: l })} />)}
          </Wrap>
        </Stack>
        <Stack label={t("defaultView")}>
          <SegmentedControl<CalendarView> value={s.defaultView} onChange={(defaultView) => void s.update({ defaultView })} options={(["month", "week", "day", "agenda"] as const).map((value) => ({ value, label: t(value) }))} />
        </Stack>
        <Stack label={t("weekStart")}>
          <SegmentedControl<string> value={String(s.weekStartsOn)} onChange={(v) => void s.update({ weekStartsOn: Number(v) as WeekStart })} options={[1, 6, 0].map((n) => ({ value: String(n), label: weekday(n) }))} />
        </Stack>
        <Stack label={t("timeFormat")}>
          <SegmentedControl<TimeFormat> value={s.timeFormat} onChange={(timeFormat) => void s.update({ timeFormat })} options={[{ value: "24h", label: t("h24") }, { value: "12h", label: t("h12") }]} />
        </Stack>
      </Section>

      <Section title={t("calendars")}>
        <CalendarToggles />
        {hasDevice && permission !== "granted" ? (
          <Row label={t("deviceAccess")} sub={t("deviceAccessSub")} onPress={() => void (permission === "denied" ? Linking.openSettings() : requestPermission())} />
        ) : null}
        <Stack label={t("defaultCalendar")}>
          <Wrap>
            {calendars.filter((c) => c.allowsModifications && c.supportsEvents !== false).map((c) => (
              <Chip key={c.id} label={c.title} dotColor={c.color} selected={c.id === target} onPress={() => void s.update({ defaultCalendar: c.id })} />
            ))}
          </Wrap>
        </Stack>
      </Section>

      <Section title={t("reminders")}>
        <Row first label={t("showReminders")}>
          <Toggle label={t("showReminders")} value={s.reminders} onChange={(v) => void setReminders(v)} />
        </Row>
        {s.reminders && !allowed ? <Row danger label={t("notificationsOff")} onPress={() => void Linking.openSettings()} /> : null}
        {s.reminders && hasDevice ? (
          <Row label={t("deviceReminders")} sub={t("deviceRemindersSub")}>
            <Toggle label={t("deviceReminders")} value={s.deviceReminders} onChange={(deviceReminders) => void s.update({ deviceReminders })} />
          </Row>
        ) : null}
        <Stack label={t("defaultReminder")}>
          <Wrap>
            {[null, 0, 5, 10, 30, 60, 1440].map((m) => (
              <Chip key={String(m)} label={m === null ? t("none") : reminderLabel(m, false)} selected={s.defaultReminder === m} onPress={() => void s.update({ defaultReminder: m })} />
            ))}
          </Wrap>
        </Stack>
      </Section>

      {isNative ? (
        <Section title={t("privacy")}>
          <Row first label={t("appLock")} sub={t("appLockSub")}>
            <Toggle label={t("appLock")} value={s.biometricLock} onChange={(v) => void setLock(v)} />
          </Row>
          {lockError ? <View style={{ paddingHorizontal: 16 }}><Hint error>{t("lockUnavailable")}</Hint></View> : null}
          {s.biometricLock ? (
            <Row label={t("widgetsLocked")}>
              <Toggle label={t("widgetsLocked")} value={s.widgetsWhenLocked} onChange={(widgetsWhenLocked) => void s.update({ widgetsWhenLocked })} />
            </Row>
          ) : null}
        </Section>
      ) : null}

      <AccountsSection />
      <DataSection />
      {isNative ? <Section title={t("widgets")}><View style={{ paddingHorizontal: 16 }}><Hint>{t("widgetsHow")}</Hint></View></Section> : null}

      <UpdatesSection />

      <Section title={t("about")}>
        <View style={styles.about}>
          <Feather name="shield" size={20} color={colors.accent} />
          <Text style={[styles.label, { color: colors.foreground, marginTop: 8 }]}>Aether Calendar</Text>
          <Hint>{t("aboutText")}</Hint>
        </View>
        <Row label={t("website")} value="vanguardarts.vip" onPress={() => void Linking.openURL("https://vanguardarts.vip/")} />
        <Row label={t("support")} onPress={() => void Linking.openURL("https://vanguardarts.vip/contact")} />
        <Row label={t("version", { v: Constants.expoConfig?.version ?? "" })} sub="© 2026 Vanguard Arts SRL · GPL-3.0-or-later" onPress={() => void Linking.openURL("https://github.com/VanguardArts/Aether-Calendar")} />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: "Inter_700Bold", fontSize: 24 },
  stack: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  label: { fontFamily: "Inter_500Medium", fontSize: 15 },
  about: { alignItems: "center", paddingHorizontal: 20, paddingTop: 16 },
});
