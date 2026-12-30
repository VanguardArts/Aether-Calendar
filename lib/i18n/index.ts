import { de as dfDe, enGB, enUS, es as dfEs, fr as dfFr, ro as dfRo } from "date-fns/locale";
import { useSyncExternalStore } from "react";

import type { Lang } from "../core/quickAdd";
import { setDateLocale } from "../dateUtils";
import { de } from "./de";
import { en, type Strings } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { ro } from "./ro";

export const LANGUAGES: Record<Lang, { name: string; strings: Strings }> = {
  en: { name: "English", strings: en },
  ro: { name: "Română", strings: ro },
  de: { name: "Deutsch", strings: de },
  es: { name: "Español", strings: es },
  fr: { name: "Français", strings: fr },
};
const DATES = { ro: dfRo, de: dfDe, es: dfEs, fr: dfFr };

let current: Lang = "en";
const listeners = new Set<() => void>();

function systemLocale(): { lang: string; region?: string | null } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const L = (require("expo-localization") as typeof import("expo-localization")).getLocales()[0];
    return { lang: L?.languageCode ?? "en", region: L?.regionCode };
  } catch {
    return { lang: "en" };
  }
}

/** Also used without React, for widgets and reminders. */
export function applyLanguage(choice: Lang | "system") {
  const system = systemLocale();
  const wanted = choice === "system" ? system.lang : choice;
  const next: Lang = wanted in LANGUAGES ? (wanted as Lang) : "en";
  setDateLocale(next === "en" ? (system.region === "US" ? enUS : enGB) : DATES[next]);
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

export type Key = keyof Strings;
export function t(key: Key, vars?: Record<string, string | number>): string {
  let s: string = LANGUAGES[current].strings[key];
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v));
  return s;
}
export const language = () => current;

const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
/** Redraws the component when the language changes. */
export function useLanguage(): Lang {
  return useSyncExternalStore(subscribe, language, language);
}

/** `t` for components: also redraws them when the language changes. */
export function useT(): typeof t {
  useLanguage();
  return t;
}
