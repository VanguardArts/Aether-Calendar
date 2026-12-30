import React, { useState } from "react";
import { Platform, View } from "react-native";

import { Button, Field, Hint, Row, Section, Sheet, useAsk } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useStore } from "@/hooks/useStore";
import { CalDavError, type CalDavErrorCode } from "@/lib/caldav/client";
import type { CalDavAccount } from "@/lib/core/store";
import { addAccount, removeAccount, syncOne } from "@/lib/data/background";
import { format } from "@/lib/dateUtils";
import { useT } from "@/lib/i18n";

export function AccountsSection() {
  const t = useT();
  const doc = useStore();
  const { refresh } = useCalendar();
  const { ask, dialog } = useAsk();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const sync = async (a: CalDavAccount) => {
    setBusy(a.id);
    await syncOne(a);
    setBusy(null);
    refresh();
  };
  const manage = async (a: CalDavAccount) => {
    const what = await ask({
      title: a.name,
      message: t("removeAccountSub"),
      options: [{ label: t("syncNow"), value: "sync" }, { label: t("remove"), value: "remove", destructive: true }],
    });
    if (what === "sync") await sync(a);
    if (what === "remove") {
      await removeAccount(a.id);
      refresh();
    }
  };
  if (Platform.OS === "web") return <Section title={t("accounts")}><View style={{ paddingHorizontal: 16 }}><Hint>{t("offline")}</Hint></View></Section>;
  return (
    <Section title={t("accounts")}>
      <View style={{ paddingHorizontal: 16 }}><Hint>{t("accountsSub")}</Hint></View>
      {(doc?.accounts ?? []).map((a) => (
        <Row
          key={a.id}
          label={a.name}
          sub={busy === a.id ? t("working") : a.lastError ? t(`err${a.lastError as CalDavErrorCode}`) : a.lastSync ? t("lastSync", { time: format(new Date(a.lastSync), "d MMM HH:mm") }) : undefined}
          onPress={() => void manage(a)}
        />
      ))}
      <Row label={t("addAccount")} value="+" onPress={() => setAdding(true)} />
      <AddAccount visible={adding} onClose={() => (setAdding(false), refresh())} />
      {dialog}
    </Section>
  );
}

function AddAccount({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const [server, setServer] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CalDavErrorCode | null>(null);
  const close = () => {
    setPassword("");
    setError(null);
    onClose();
  };
  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      await addAccount(server, username.trim(), password);
      setServer("");
      setUsername("");
      close();
    } catch (e) {
      setError(e instanceof CalDavError ? e.code : "server");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title={t("addAccount")} onClose={close} action={{ label: t("cancel"), onPress: close }}>
      <Field label={t("server")} value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Field label={t("username")} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" />
      <Field label={t("password")} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="password" />
      <Hint>{t("appPassword")}</Hint>
      {error ? <Hint error>{t(`err${error}`)}</Hint> : null}
      <Button label={busy ? t("connecting") : t("connect")} disabled={busy || !server.trim() || !username.trim() || !password} onPress={() => void connect()} />
    </Sheet>
  );
}
