import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { SegmentedControl } from "@/components/common";
import { Button, Hint, Row, Section } from "@/components/ui";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { releasePage } from "@/lib/core/updates";
import type { UpdateChecks } from "@/lib/data/settings";
import { canCheckUpdates, checkNow, currentVersion, useUpdateState } from "@/lib/data/updates";
import { useT } from "@/lib/i18n";

export function UpdatesSection() {
  const colors = useColors();
  const t = useT();
  const { updates, update } = useSettings();
  const { status, found } = useUpdateState();
  if (!canCheckUpdates) return null;
  const result = { idle: undefined, checking: t("updateChecking"), current: t("updateCurrent", { v: currentVersion }), failed: t("updateFailed") }[status];
  return (
    <Section title={t("updates")}>
      <View style={styles.stack}>
        <SegmentedControl<UpdateChecks>
          value={updates}
          onChange={(v) => void update({ updates: v })}
          options={[{ value: "auto", label: t("updatesAuto") }, { value: "manual", label: t("updatesManual") }, { value: "off", label: t("updatesOff") }]}
        />
        <Hint>{t(updates === "auto" ? "updatesAutoSub" : updates === "manual" ? "updatesManualSub" : "updatesOffSub")}</Hint>
      </View>
      {updates === "off" ? null : <Row label={t("updateCheck")} sub={result} onPress={() => void checkNow()} />}
      {found && updates !== "off" ? (
        <View style={[styles.stack, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
          <Text accessibilityLiveRegion="polite" style={[styles.title, { color: colors.foreground }]}>{t("updateFound", { v: found.version })}</Text>
          <Hint>{t("updateHow")}</Hint>
          <Button icon="external-link" label={t("updateOpen")} onPress={() => void Linking.openURL(releasePage(found.version))} />
          {found.notes ? <Hint>{found.notes}</Hint> : null}
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
