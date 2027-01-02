import { useAsk } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { importIcs, type Parsed } from "@/lib/data/transfer";
import { useT } from "@/lib/i18n";

/** Asks where an .ics file should go, and puts it there. `dialog` must be rendered. */
export function useImport() {
  const t = useT();
  const { calendars, refresh, notify } = useCalendar();
  const { ask, dialog } = useAsk();
  const importAll = async (parsed: Parsed) => {
    const id = await ask({
      title: t("importTo", { n: parsed.events.length + parsed.tasks.length }),
      options: calendars.filter((c) => c.kind !== "device" && c.allowsModifications).map((c) => ({ label: c.title, value: c.id })),
    });
    if (!id) return;
    try {
      const r = await importIcs(parsed, id);
      refresh();
      notify(t("imported", { n: r.added, s: r.skipped }));
    } catch (e) {
      console.warn("Import failed", e);
      notify(t("saveFailed"));
    }
  };
  return { importAll, dialog };
}
