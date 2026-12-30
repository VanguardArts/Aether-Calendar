import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { readSettings, writeSettings, type Settings } from "@/lib/data/settings";
import { applyLanguage } from "@/lib/i18n";

interface SettingsValue extends Settings {
  update: (patch: Partial<Settings>) => Promise<void>;
}
const SettingsContext = createContext<SettingsValue | undefined>(undefined);

/** Nothing below is drawn until the settings, and so the lock, are known. */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const latest = useRef<Settings | null>(null);

  useEffect(() => {
    void readSettings().then((s) => {
      applyLanguage(s.language);
      latest.current = s;
      setSettings(s);
    });
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...latest.current!, ...patch };
    latest.current = next;
    if (patch.language) applyLanguage(patch.language);
    setSettings(next);
    await writeSettings(next);
  }, []);

  const value = useMemo(() => settings && { ...settings, update }, [settings, update]);
  return value ? <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider> : null;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
