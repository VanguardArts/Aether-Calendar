import * as Haptics from "expo-haptics";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { useSettings } from "@/context/SettingsContext";
import type { AetherCalendar, AetherEvent, AetherTask, EventDraft, EventRef, Reply, Scope, TaskDraft } from "@/lib/core/types";
import { runAutoBackup } from "@/lib/data/autoBackup";
import { askForNotifications, refreshReminders, startBackgroundRefresh, syncAll } from "@/lib/data/background";
import { loadStore } from "@/lib/data/privateStore";
import {
  device, devicePermission, ensureDeviceCalendar, getCalendars, getDetails, getEvents, getTasks, onAnyChange, removeEventIn,
  removeTaskIn, replyTo, saveEventIn, saveTaskIn, type Permission,
} from "@/lib/data/repository";
import { completeTask } from "@/lib/core/tasks";
import { wallToLocalDate } from "@/lib/core/tz";
import { format } from "@/lib/dateUtils";
import { movedDraft } from "@/lib/draft";
import { t } from "@/lib/i18n";
import { applyPending, hide, shift, type Pending } from "@/lib/pending";
import { refreshWidgets } from "@/lib/widgets/bridge";

const UNDO_MS = 5000;
const SYNC_EVERY_MS = 15 * 60000;

export interface Toast {
  id: number;
  message: string;
  undo?: () => void;
}
interface CalendarValue {
  calendars: AetherCalendar[];
  tasks: AetherTask[];
  /** Goes up whenever any calendar may have changed. */
  version: number;
  ops: Pending[];
  ready: boolean;
  failed: boolean;
  hasDevice: boolean;
  permission: Permission;
  requestPermission: () => Promise<Permission>;
  refresh: () => void;
  save: (ref: EventRef | null, draft: EventDraft, scope: Scope) => Promise<void>;
  remove: (event: AetherEvent, scope: Scope) => void;
  move: (event: AetherEvent, deltaMs: number, scope: Scope) => void;
  reply: (event: AetherEvent, answer: Reply, scope: "this" | "all") => Promise<void>;
  saveTask: (id: string | null, draft: TaskDraft) => Promise<void>;
  /** Tick off or reopen. A repeating task moves on to its next date. */
  toggleTask: (task: AetherTask) => Promise<void>;
  removeTask: (task: AetherTask) => void;
  toast: Toast | null;
  notify: (message: string) => void;
}
const CalendarContext = createContext<CalendarValue | undefined>(undefined);

const buzz = () => {
  if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const settings = useSettings();
  const [calendars, setCalendars] = useState<AetherCalendar[]>([]);
  const [allTasks, setTasks] = useState<AetherTask[]>([]);
  const [permission, setPermission] = useState<Permission>("undetermined");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [ops, setOps] = useState<Pending[]>([]);
  const [hiddenTask, setHiddenTask] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const versionRef = useRef(0);
  const refresh = useCallback(() => setVersion(++versionRef.current), []);

  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((message: string, undo?: () => void) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, undo });
    toastTimer.current = setTimeout(() => setToast(null), undo ? UNDO_MS : 3500);
  }, []);
  const notify = useCallback((m: string) => show(m), [show]);

  // One undoable change at a time: a new one writes the previous one first.
  const waiting = useRef<{ op: Pending; timer: ReturnType<typeof setTimeout> } | null>(null);
  const lastWrite = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback((): Promise<void> => {
    const w = waiting.current;
    if (!w) return lastWrite.current;
    waiting.current = null;
    clearTimeout(w.timer);
    setToast((x) => (x?.undo ? null : x));
    lastWrite.current = lastWrite.current.then(async () => {
      w.op.until = versionRef.current + 1;
      try {
        await w.op.commit();
        void syncSoon();
      } catch (e) {
        console.warn("Could not save", e);
        setOps((l) => l.filter((o) => o !== w.op));
        show(t("saveFailed"));
      }
      refresh();
    });
    return lastWrite.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, show]);

  const later = useCallback((op: Pending, message: string, onUndo?: () => void) => {
    void flush();
    setOps((l) => [...l.filter((o) => o.until === null || o.until > versionRef.current), op]);
    waiting.current = { op, timer: setTimeout(() => void flush(), UNDO_MS) };
    buzz();
    show(message, () => {
      if (waiting.current?.op !== op) return;
      clearTimeout(waiting.current.timer);
      waiting.current = null;
      setOps((l) => l.filter((o) => o !== op));
      onUndo?.();
      setToast(null);
    });
  }, [flush, show]);

  const syncTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const syncSoon = useCallback(async () => {
    if (!(await loadStore()).accounts.length) return;
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => void syncAll(), 2000);
  }, []);

  const save = useCallback(async (ref: EventRef | null, draft: EventDraft, scope: Scope) => {
    await flush();
    await saveEventIn(ref, draft, scope);
    if (draft.reminders.length) askForNotifications();
    buzz();
    refresh();
    void syncSoon();
  }, [flush, refresh, syncSoon]);

  const remove = useCallback((e: AetherEvent, scope: Scope) => {
    later({ until: null, apply: hide(e, scope), commit: () => removeEventIn(e, scope) }, t("eventDeleted"));
  }, [later]);

  const move = useCallback((e: AetherEvent, deltaMs: number, scope: Scope) => {
    later({
      until: null,
      apply: shift(e, scope, deltaMs),
      // The list leaves out guests and a series' own rule: read them first.
      commit: async () => {
        const d = await getDetails(e);
        await saveEventIn(e, { ...movedDraft(e, deltaMs, d.rrule), attendees: d.attendees }, scope);
      },
    }, t("eventMoved"));
  }, [later]);

  const saveTask = useCallback(async (id: string | null, draft: TaskDraft) => {
    await flush();
    await saveTaskIn(id, draft);
    if (draft.due) askForNotifications();
    refresh();
    void syncSoon();
  }, [flush, refresh, syncSoon]);

  const reply = useCallback(async (e: AetherEvent, answer: Reply, scope: "this" | "all") => {
    await flush();
    await replyTo(e, answer, scope);
    buzz();
    refresh();
    void syncSoon();
  }, [flush, refresh, syncSoon]);

  const toggleTask = useCallback(async ({ id, ...task }: AetherTask) => {
    const next = task.completedAt ? { ...task, completedAt: undefined } : completeTask(task);
    await saveTask(id, next);
    if (task.completedAt || next.completedAt) return;
    show(t("taskNext", { date: format(wallToLocalDate(next.due!), "EEE d MMM") }), () => {
      setToast(null);
      void saveTask(id, task).catch(() => show(t("saveFailed")));
    });
  }, [saveTask, show]);

  const removeTask = useCallback((task: AetherTask) => {
    later({
      until: null,
      apply: (l) => l,
      commit: () =>
        removeTaskIn(task.id).catch((e) => {
          setHiddenTask(null);
          throw e;
        }),
    }, t("taskDeleted"), () => setHiddenTask(null));
    setHiddenTask(task.id);
  }, [later]);

  // Start: see what is allowed, then keep listening for changes.
  useEffect(() => {
    void devicePermission().then(async (p) => {
      if (p === "granted") await ensureDeviceCalendar().catch(() => {});
      setPermission(p);
      setReady(true);
      refresh();
    });
    void startBackgroundRefresh();
    void syncAll();
  }, [refresh]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = onAnyChange(() => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 250);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
    // Android only lets us listen once access is granted.
  }, [permission, refresh]);

  const lastSync = useRef(Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") void flush();
      if (s !== "active") return;
      void devicePermission().then(setPermission);
      refresh();
      if (Date.now() - lastSync.current > SYNC_EVERY_MS) {
        lastSync.current = Date.now();
        void syncAll();
      }
    });
    return () => sub.remove();
  }, [flush, refresh]);

  useEffect(() => {
    let live = true;
    Promise.all([getCalendars(), getTasks()]).then(
      ([c, x]) => {
        if (!live) return;
        setCalendars(c);
        setTasks(x);
        setFailed(false);
      },
      (e) => {
        console.warn("Could not load calendars", e);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [version, permission, settings.language]);

  const warned = useRef(false);
  // Widgets, reminders and backups follow every change, but not every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      refreshReminders().catch((e) => console.warn("Reminders", e));
      void refreshWidgets(settings.biometricLock && !settings.widgetsWhenLocked);
      void runAutoBackup().then((r) => {
        if (r !== "failed" || warned.current) return;
        warned.current = true;
        show(t("autoBackupFailed"));
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [version, permission, settings, show]);

  const requestPermission = useCallback(async () => {
    const p = await devicePermission(true);
    if (p === "granted") await ensureDeviceCalendar().catch(() => {});
    setPermission(p);
    refresh();
    return p;
  }, [refresh]);

  const tasks = useMemo(
    () => allTasks.filter((x) => x.id !== hiddenTask && !settings.hiddenCalendars.includes(x.calendarId)),
    [allTasks, hiddenTask, settings.hiddenCalendars],
  );
  const value = useMemo(
    () => ({
      calendars, tasks, version, ops, ready, failed, hasDevice: !!device, permission, requestPermission, refresh, save, remove, move,
      reply, saveTask, toggleTask, removeTask, toast, notify,
    }),
    [calendars, tasks, version, ops, ready, failed, permission, requestPermission, refresh, save, remove, move, reply, saveTask, toggleTask, removeTask, toast, notify],
  );
  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>;
}

export function useCalendar(): CalendarValue {
  const ctx = useContext(CalendarContext);
  if (!ctx) throw new Error("useCalendar must be used within CalendarProvider");
  return ctx;
}

/** Events in a range, kept up to date. Old ones stay visible while loading. */
export function useEvents(from: Date, to: Date, query?: string) {
  const { version, ops, ready } = useCalendar();
  const { hiddenCalendars } = useSettings();
  const [data, setData] = useState<{ events: AetherEvent[]; version: number }>({ events: [], version: -1 });
  const [failed, setFailed] = useState(false);
  const a = from.getTime(), b = to.getTime();
  const hidden = hiddenCalendars.join("\n");

  useEffect(() => {
    if (!ready || query === "") return;
    let live = true;
    getEvents(a, b, { query, hidden: hidden.split("\n") }).then(
      (events) => {
        if (!live) return;
        setData({ events, version });
        setFailed(false);
      },
      (e) => {
        console.warn("Could not load events", e);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [a, b, query, hidden, version, ready]);

  const events = useMemo(() => applyPending(data.events, data.version, ops), [data, ops]);
  return { events, loaded: data.version >= 0, failed };
}
