import type { AetherCalendar } from "./core/types";

/** The calendar a new event goes to unless another is picked. */
export function pickCalendar(calendars: AetherCalendar[], wanted?: string | null): string {
  const ok = calendars.filter((c) => c.allowsModifications && c.supportsEvents !== false);
  return (ok.find((c) => c.id === wanted) ?? ok.find((c) => c.kind === "device" && c.isPrimary) ?? ok[0])?.id ?? "private:aether";
}
