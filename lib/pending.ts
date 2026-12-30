import type { AetherEvent, EventRef, Scope } from "./core/types";

/** A change the user can still undo: shown at once, written a little later. */
export interface Pending {
  /** Data loaded at this version or later already contains the change. */
  until: number | null;
  apply: (events: AetherEvent[]) => AetherEvent[];
  commit: () => Promise<void>;
}

export function inScope(e: AetherEvent, ref: EventRef, scope: Scope): boolean {
  if (e.id !== ref.id || e.calendarId !== ref.calendarId) return false;
  if (!ref.recurring || scope === "all") return true;
  return scope === "this" ? e.instance === ref.instance : e.instance >= ref.instance;
}

export const hide = (ref: EventRef, scope: Scope) => (events: AetherEvent[]) => events.filter((e) => !inScope(e, ref, scope));

export const shift = (ref: EventRef, scope: Scope, deltaMs: number) => (events: AetherEvent[]) =>
  events.map((e) =>
    inScope(e, ref, scope)
      ? {
          ...e,
          startDate: new Date(Date.parse(e.startDate) + deltaMs).toISOString(),
          endDate: new Date(Date.parse(e.endDate) + deltaMs).toISOString(),
        }
      : e,
  );

export function applyPending(events: AetherEvent[], loadedAt: number, ops: Pending[]): AetherEvent[] {
  return ops.reduce((list, o) => (o.until === null || loadedAt < o.until ? o.apply(list) : list), events);
}
