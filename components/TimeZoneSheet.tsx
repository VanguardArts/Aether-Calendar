import React, { useEffect, useMemo, useState } from "react";

import { Field, Row, Sheet } from "@/components/ui";
import { deviceTimeZone, isValidTimeZone, offsetAt } from "@/lib/core/tz";
import { useT } from "@/lib/i18n";
import { native } from "@/modules/aether-native";

async function zones(): Promise<string[]> {
  const list = native ? await native.getTimeZones() : ((Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? []);
  return [...new Set(["UTC", ...list.filter((z) => z.includes("/") && !/^(Etc|SystemV)\//.test(z))])].sort();
}
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/_/g, " ");

export function zoneLabel(z: string): string {
  const min = Math.round(offsetAt(Date.now(), z) / 60000);
  const a = Math.abs(min);
  return `UTC${min < 0 ? "−" : "+"}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, "0")}` : ""}`;
}

export function TimeZoneSheet({ visible, value, onChange, onClose }: { visible: boolean; value: string; onChange: (z: string) => void; onClose: () => void }) {
  const t = useT();
  const [all, setAll] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!visible) return;
    setQuery("");
    void zones().then(setAll, () => setAll([]));
  }, [visible]);
  const shown = useMemo(() => {
    const q = plain(query.trim());
    const list = q ? all.filter((z) => plain(z).includes(q)) : [value, deviceTimeZone(), "UTC", ...all];
    return [...new Set(list)].filter(isValidTimeZone).slice(0, 30);
  }, [all, query, value]);
  return (
    <Sheet visible={visible} title={t("timeZone")} onClose={onClose}>
      <Field label={t("searchTimeZone")} value={query} onChangeText={setQuery} autoCorrect={false} />
      {shown.map((z, i) => (
        <Row key={z} first={i === 0} label={z.replace(/_/g, " ")} value={z === value ? `✓ ${zoneLabel(z)}` : zoneLabel(z)} onPress={() => (onChange(z), onClose())} />
      ))}
    </Sheet>
  );
}
