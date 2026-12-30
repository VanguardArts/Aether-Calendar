import type { Question } from "@/components/ui";
import type { AetherEvent, Scope } from "@/lib/core/types";
import { t } from "@/lib/i18n";

type Ask = <T extends string>(q: Question<T>) => Promise<T | null>;

/** Which events of a series a change is for. Null when cancelled. */
export async function askScope(ask: Ask, e: Pick<AetherEvent, "recurring">, kind: "edit" | "delete", allowed: Scope[] = ["this", "future", "all"]): Promise<Scope | null> {
  if (!e.recurring) return "all";
  if (allowed.length === 1) return allowed[0];
  const labels = { this: t("scopeThis"), future: t("scopeFuture"), all: t("scopeAll") };
  return ask<Scope>({
    title: t(kind === "edit" ? "scopeEdit" : "scopeDelete"),
    options: allowed.map((value) => ({ value, label: labels[value], destructive: kind === "delete" })),
  });
}
