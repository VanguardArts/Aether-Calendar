import React, { useEffect, useState } from "react";

import { Button, Field, Hint, Row, Section, Sheet, useAsk } from "@/components/ui";
import { useImport } from "@/components/useImport";
import { useCalendar } from "@/context/CalendarContext";
import { MIN_PASSPHRASE } from "@/lib/core/crypto";
import { localDay } from "@/lib/core/tz";
import { canAutoBackup, pickBackupFolder, readAutoBackup, runAutoBackup, startAutoBackup, stopAutoBackup, type AutoBackup } from "@/lib/data/autoBackup";
import { makeBackup, privateIcs, readIcs, restoreBackup, type Parsed } from "@/lib/data/transfer";
import { format } from "@/lib/dateUtils";
import { pickText, shareFile } from "@/lib/files";
import { useT } from "@/lib/i18n";

/** Let the "working" text appear before the heavy key derivation starts. */
const breathe = () => new Promise((r) => setTimeout(r, 50));

export function DataSection() {
  const t = useT();
  const { refresh, notify, version } = useCalendar();
  const { importAll, dialog: importDialog } = useImport();
  const { ask, dialog } = useAsk();
  const [mode, setMode] = useState<"backup" | "restore" | "auto" | null>(null);
  const [auto, setAuto] = useState<AutoBackup | null>(null);
  const reload = () => readAutoBackup().then(setAuto);
  useEffect(() => void reload(), [version]);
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
    await importAll(parsed);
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
    if (mode !== "restore" && first !== second) return setError(t("passphraseMismatch"));
    setBusy(true);
    setError(null);
    await breathe();
    try {
      if (mode === "auto") {
        const place = await pickBackupFolder();
        if (!place) return;
        const saved = await startAutoBackup(first, place);
        close();
        notify(t(saved ? "autoBackupSaved" : "autoBackupFailed"));
        await reload();
      } else if (mode === "backup") {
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
      setError(t(mode === "restore" ? "restoreFailed" : "saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const manageAuto = async () => {
    if (!auto) return setMode("auto");
    const what = await ask({
      title: t("autoBackup"),
      message: t("autoBackupFolder", { folder: auto.folder }),
      options: [
        { label: t("backupNow"), value: "now" }, { label: t("autoBackupChange"), value: "change" },
        { label: t("turnOff"), value: "off", destructive: true },
      ],
    });
    if (what === "change") return setMode("auto");
    if (what === "off") await stopAutoBackup();
    if (what === "now") notify(t((await runAutoBackup(true)) === "saved" ? "autoBackupSaved" : "autoBackupFailed"));
    await reload();
  };
  const autoSub = !auto ? t("autoBackupSub")
    : auto.failed ? t("autoBackupFailed")
    : auto.lastAt ? t("autoBackupLast", { time: format(new Date(auto.lastAt), "d MMM HH:mm") }) : undefined;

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
      {canAutoBackup ? <Row danger={auto?.failed} label={t("autoBackup")} sub={autoSub} value={t(auto ? "on" : "updatesOff")} onPress={() => void manageAuto()} /> : null}
      <Row label={t("restore")} onPress={() => void startRestore()} />
      <Sheet visible={!!mode} title={t(mode === "restore" ? "restore" : mode === "auto" ? "autoBackup" : "backup")} onClose={close} action={{ label: t("cancel"), onPress: close }}>
        <Field label={t("passphrase")} value={first} onChangeText={setFirst} secureTextEntry autoCapitalize="none" autoFocus />
        {mode === "backup" || mode === "auto" ? (
          <>
            <Field label={t("passphraseRepeat")} value={second} onChangeText={setSecond} secureTextEntry autoCapitalize="none" />
            <Hint>{t("passphraseSub")}</Hint>
            {mode === "auto" ? <Hint>{t("autoBackupHow")}</Hint> : null}
          </>
        ) : null}
        {error ? <Hint error>{error}</Hint> : null}
        <Button
          label={busy ? t("working") : t(mode === "restore" ? "restore" : mode === "auto" ? "chooseFolder" : "backup")}
          disabled={busy || (mode !== "restore" ? first.length < MIN_PASSPHRASE : !first)}
          onPress={() => void run()}
        />
      </Sheet>
      {dialog}
      {importDialog}
    </Section>
  );
}
