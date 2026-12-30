import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { patchWidgetState, type AgendaMode } from "@/lib/widgets/state";

import { renderWidget } from "./widgets/render";

/**
 * Android calls this for every widget event, also while the app is closed.
 * OPEN_APP and OPEN_URI taps are handled by the library itself.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetAction === "WIDGET_DELETED") return;
  if (props.widgetAction === "WIDGET_CLICK") await handleClick(props.clickAction ?? "");
  props.renderWidget(await renderWidget(props.widgetInfo.widgetName));
}

async function handleClick(action: string): Promise<void> {
  if (action === "MONTH_PREV") await patchWidgetState((s) => ({ monthOffset: s.monthOffset - 1 }));
  if (action === "MONTH_NEXT") await patchWidgetState((s) => ({ monthOffset: s.monthOffset + 1 }));
  if (action === "AGENDA_PREV") await patchWidgetState((s) => ({ agendaOffset: s.agendaOffset - 1 }));
  if (action === "AGENDA_NEXT") await patchWidgetState((s) => ({ agendaOffset: s.agendaOffset + 1 }));
  const mode = /^AGENDA_MODE_(DAY|WEEK|MONTH)$/.exec(action)?.[1];
  if (mode) await patchWidgetState(() => ({ agendaMode: mode.toLowerCase() as AgendaMode, agendaOffset: 0 }));
}
