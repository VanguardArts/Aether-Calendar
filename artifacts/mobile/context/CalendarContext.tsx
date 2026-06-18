import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { createBackend } from "@/lib/calendar/backend";
import type {
  AetherCalendar,
  AetherEvent,
  EventInput,
} from "@/lib/calendar/types";
import { refreshWidgets } from "@/lib/widgets/widgetBridge";
import { addMonths, endOfMonth, startOfMonth } from "@/lib/dateUtils";

export type PermissionState = "undetermined" | "granted" | "denied";

interface CalendarContextValue {
  calendars: AetherCalendar[];
  events: AetherEvent[];
  loading: boolean;
  permission: PermissionState;
  isNative: boolean;
  focusDate: Date | null;
  setFocusDate: (date: Date | null) => void;
  requestPermission: () => Promise<void>;
  refresh: () => Promise<void>;
  createEvent: (input: EventInput) => Promise<void>;
  updateEvent: (id: string, input: EventInput) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  getEventById: (id: string) => AetherEvent | undefined;
}

const CalendarContext = createContext<CalendarContextValue | undefined>(
  undefined,
);

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const backend = useMemo(() => createBackend(), []);
  const [calendars, setCalendars] = useState<AetherCalendar[]>([]);
  const [events, setEvents] = useState<AetherEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [permission, setPermission] = useState<PermissionState>(
    backend.isNative ? "undetermined" : "granted",
  );
  const [focusDate, setFocusDate] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cals = await backend.getCalendars();
      const start = addMonths(startOfMonth(new Date()), -12);
      const end = addMonths(endOfMonth(new Date()), 12);
      const evts = await backend.getEvents(start, end);
      setCalendars(cals);
      setEvents(evts);
      void refreshWidgets();
    } catch (err) {
      console.warn("Failed to load calendar data", err);
    } finally {
      setLoading(false);
    }
  }, [backend]);

  const requestPermission = useCallback(async () => {
    const ok = await backend.requestPermissions();
    setPermission(ok ? "granted" : "denied");
    if (ok) await load();
    else setLoading(false);
  }, [backend, load]);

  useEffect(() => {
    (async () => {
      if (!backend.isNative) {
        setPermission("granted");
        await load();
        return;
      }
      const ok = await backend.requestPermissions();
      setPermission(ok ? "granted" : "denied");
      if (ok) await load();
      else setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createEvent = useCallback(
    async (input: EventInput) => {
      await backend.createEvent(input);
      await load();
    },
    [backend, load],
  );

  const updateEvent = useCallback(
    async (id: string, input: EventInput) => {
      await backend.updateEvent(id, input);
      await load();
    },
    [backend, load],
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      await backend.deleteEvent(id);
      await load();
    },
    [backend, load],
  );

  const getEventById = useCallback(
    (id: string) => events.find((e) => e.id === id),
    [events],
  );

  const value: CalendarContextValue = {
    calendars,
    events,
    loading,
    permission,
    isNative: backend.isNative,
    focusDate,
    setFocusDate,
    requestPermission,
    refresh: load,
    createEvent,
    updateEvent,
    deleteEvent,
    getEventById,
  };

  return (
    <CalendarContext.Provider value={value}>
      {children}
    </CalendarContext.Provider>
  );
}

export function useCalendar(): CalendarContextValue {
  const ctx = useContext(CalendarContext);
  if (!ctx) throw new Error("useCalendar must be used within CalendarProvider");
  return ctx;
}
