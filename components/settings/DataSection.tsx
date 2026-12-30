import React, { useState } from "react";

import { Button, Field, Hint, Row, Section, Sheet, useAsk } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { MIN_PASSPHRASE } from "@/lib/core/crypto";
import { localDay } from "@/lib/core/tz";
import { importIcs, makeBackup, privateIcs, readIcs, restoreBackup, type Parsed } from "@/lib/data/transfer";
import { pickText, shareFile } from "@/lib/files";
import { useT } from "@/lib/i18n";

/** Let the "working" text appear before the heavy key derivation starts. */
const breathe = () => new Promise((r) => setTimeout(r, 50));

export function DataSection() {
  const t = useT();
  const { calendars, refresh, notify } = useCalendar();
  const { ask, dialog } = useAsk();
  const [mode, setMode] = useState<"backup" | "restore" | null>(null);
  const [file, setFile] = useState("");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setMode(null);
    setFirst("");
    setSecond("");
    setFile("");
    setError(null);
  };

  const doImport = async () => {
    let parsed: Parsed;
    try {
      const text = await pickText();
      if (text === null) return;
      parsed = readIcs(text);
      if (!parsed.events.length && !parsed.tasks.length) throw new Error("Nothing to import");
    } catch (e) {
      console.warn("Import failed", e);
      return notify(t("importFailed"));
    }
    const targets = calendars.filter((c) => c.kind !== "device" && c.allowsModifications);
    const id = await ask({
      title: t("importTo", { n: parsed.events.length + parsed.tasks.length }),
      options: targets.map((c) => ({ label: c.title, value: c.id })),
    });
    if (!id) return;
    try {
      const r = await importIcs(parsed, id);
      refresh();
      notify(t("imported", { n: r.added, s: r.skipped }));
    } catch (e) {
      console.warn("Import failed", e);
      notify(t("saveFailed"));
    }
  };

  const doExport = async () => {
    const ok = await ask({ title: t("exportIcs"), message: t("exportWarning"), options: [{ label: t("share"), value: "yes" }] });
    if (!ok) return;
    try {
      await shareFile(`aether-${localDay(new Date())}.ics`, await privateIcs(), "text/calendar");
    } catch (e) {
      console.warn("Export failed", e);
      notify(t("saveFailed"));
    }
  };

  const run = async () => {
    if (mode === "backup" && first !== second) return setError(t("passphraseMismatch"));
    setBusy(true);
    setError(null);
    await breathe();
    try {
      if (mode === "backup") {
        const text = await makeBackup(first);
        close();
        await shareFile(`aether-${localDay(new Date())}.aetherbackup`, text, "application/octet-stream");
      } else {
        await restoreBackup(file, first);
        close();
        refresh();
        notify(t("restored"));
      }
    } catch (e) {
      console.warn(mode, "failed", e);
      setError(t(mode === "backup" ? "saveFailed" : "restoreFailed"));
    } finally {
      setBusy(false);
    }
  };

  const startRestore = async () => {
    const text = await pickText().catch(() => null);
    if (text === null) return;
    setFile(text);
    setMode("restore");
  };

  return (
    <Section title={t("data")}>
      <Row first label={t("importIcs")} onPress={() => void doImport()} />
      <Row label={t("exportIcs")} onPress={() => void doExport()} />
      <Row label={t("backup")} sub={t("backupScope")} onPress={() => setMode("backup")} />
      <Row label={t("restore")} onPress={() => void startRestore()} />
      <Sheet visible={!!mode} title={mode === "restore" ? t("restore") : t("backup")} onClose={close} action={{ label: t("cancel"), onPress: close }}>
        <Field label={t("passphrase")} value={first} onChangeText={setFirst} secureTextEntry autoCapitalize="none" autoFocus />
        {mode === "backup" ? (
          <>
            <Field label={t("passphraseRepeat")} value={second} onChangeText={setSecond} secureTextEntry autoCapitalize="none" />
            <Hint>{t("passphraseSub")}</Hint>
          </>
        ) : null}
        {error ? <Hint error>{error}</Hint> : null}
        <Button
          label={busy ? t("working") : mode === "restore" ? t("restore") : t("backup")}
          disabled={busy || (mode === "backup" ? first.length < MIN_PASSPHRASE : !first)}
          onPress={() => void run()}
        />
      </Sheet>
      {dialog}
    </Section>
  );
}
