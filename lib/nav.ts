import type { AetherEvent, EventDraft } from "./core/types";

/**
 * What the editor should open. Occurrences cannot be looked up by an id in
 * the address, so they are handed over here.
 */
let next: { event?: AetherEvent; draft?: Partial<EventDraft> } = {};
export function editorOpens(what: typeof next) {
  next = what;
}
export const editorInput = () => next;
