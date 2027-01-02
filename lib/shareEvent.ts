import type { EventDraft } from "./core/types";
import { eventIcs } from "./data/transfer";
import { shareFile } from "./files";
import { t } from "./i18n";

export async function shareEvent(id: string | undefined, d: EventDraft): Promise<void> {
  const name = d.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 40) || "event";
  await shareFile(`${name}.ics`, await eventIcs(id, { ...d, title: d.title.trim() || t("noTitle") }), "text/calendar");
}
