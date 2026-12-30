import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import type { TimeFormat, WeekStart } from "@/lib/dateUtils";

export type CalendarView = "month" | "week" | "day";

interface Settings {
  defaultView: CalendarView;
  weekStartsOn: WeekStart;
  timeFormat: TimeFormat;
  biometricLock: boolean;
}

const DEFAULTS: Settings = {
  defaultView: "month",
  weekStartsOn: 0,
  timeFormat: "12h",
  biometricLock: false,
};

const STORAGE_KEY = "aether.settings.v1";

interface SettingsContextValue extends Settings {
  loaded: boolean;
  setDefaultView: (v: CalendarView) => void;
  setWeekStartsOn: (v: WeekStart) => void;
  setTimeFormat: (v: TimeFormat) => void;
  setBiometricLock: (v: boolean) => void;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(
  undefined,
);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
      } catch {
        // ignore corrupt settings
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value: SettingsContextValue = {
    ...settings,
    loaded,
    setDefaultView: (v) => update({ defaultView: v }),
    setWeekStartsOn: (v) => update({ weekStartsOn: v }),
    setTimeFormat: (v) => update({ timeFormat: v }),
    setBiometricLock: (v) => update({ biometricLock: v }),
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
