import { parseSimpleRule, WEEKDAYS } from "./core/rrule";
import { wallToLocalDate } from "./core/tz";
import { format } from "./dateUtils";
import { t } from "./i18n";

const NAMES = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" } as const;

/** "Weekly · Mon, Wed · until 3 May 2027" */
export function repeatText(rrule: string, tz: string | null): string {
  const r = parseSimpleRule(rrule, tz);
  if (!r) return t("custom");
  const parts = [r.interval === 1 ? t(NAMES[r.freq]) : `${t("every")} ${r.interval} ${t(`unit${r.freq}`)}`];
  // 3 January 2027 is a Sunday.
  if (r.freq === "WEEKLY" && r.byDay.length) parts.push(r.byDay.map((d) => format(new Date(2027, 0, 3 + WEEKDAYS.indexOf(d as "MO")), "EEE")).join(", "));
  if (r.freq === "MONTHLY" && r.byDay.length) parts.push(t("sameWeekday"));
  if (r.until) parts.push(t("untilDate", { date: format(wallToLocalDate(r.until), "d MMM yyyy") }));
  if (r.count) parts.push(`${r.count} ${t("times")}`);
  return parts.join(" · ");
}
