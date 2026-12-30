import AsyncStorage from "@react-native-async-storage/async-storage";

import { localDay } from "../core/tz";

/** Which month or day range each widget shows. Events are never stored here. */
const KEY = "aether.widget.state.v2";
export type AgendaMode = "day" | "week" | "month";
export interface WidgetState {
  monthOffset: number;
  agendaMode: AgendaMode;
  agendaOffset: number;
  /** The day the offsets were set: "two months ahead" means nothing tomorrow. */
  day: string;
}

export async function readWidgetState(now = new Date()): Promise<WidgetState> {
  const today = localDay(now);
  const fresh: WidgetState = { monthOffset: 0, agendaMode: "day", agendaOffset: 0, day: today };
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as WidgetState | null;
    if (!saved) return fresh;
    return saved.day === today ? { ...fresh, ...saved } : { ...fresh, agendaMode: saved.agendaMode };
  } catch {
    return fresh;
  }
}
export async function patchWidgetState(fn: (s: WidgetState) => Partial<WidgetState>): Promise<void> {
  const s = await readWidgetState();
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...s, ...fn(s) }));
}
