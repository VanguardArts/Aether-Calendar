import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { patchWidgetState, readWidgetState } from "@/lib/widgets/widgetStore";
import type { AgendaMode } from "@/lib/widgets/widgetTypes";

import { renderWidget } from "./widgets/render";

/**
 * Headless task that the Android system invokes for every widget lifecycle
 * event. State-changing taps (prev/next/mode) mutate the persisted widget state
 * and redraw; OPEN_APP / OPEN_URI taps are handled natively by the library.
 */
export async function widgetTaskHandler(
  props: WidgetTaskHandlerProps,
): Promise<void> {
  const name = props.widgetInfo.widgetName;

  switch (props.widgetAction) {
    case "WIDGET_ADDED":
    case "WIDGET_UPDATE":
    case "WIDGET_RESIZED":
      props.renderWidget(await renderWidget(name));
      break;

    case "WIDGET_CLICK":
      await handleClick(name, props.clickAction);
      props.renderWidget(await renderWidget(name));
      break;

    case "WIDGET_DELETED":
    default:
      break;
  }
}

async function handleClick(
  name: string,
  clickAction?: string,
): Promise<void> {
  switch (clickAction) {
    case "MONTH_PREV":
      await adjust("monthOffset", -1);
      break;
    case "MONTH_NEXT":
      await adjust("monthOffset", 1);
      break;
    case "AGENDA_PREV":
      await adjust("agendaOffset", -1);
      break;
    case "AGENDA_NEXT":
      await adjust("agendaOffset", 1);
      break;
    case "AGENDA_MODE_DAY":
      await setMode("day");
      break;
    case "AGENDA_MODE_WEEK":
      await setMode("week");
      break;
    case "AGENDA_MODE_MONTH":
      await setMode("month");
      break;
    default:
      break;
  }
}

async function adjust(
  key: "monthOffset" | "agendaOffset",
  delta: number,
): Promise<void> {
  const current = await readWidgetState();
  await patchWidgetState({ [key]: current[key] + delta });
}

async function setMode(mode: AgendaMode): Promise<void> {
  await patchWidgetState({ agendaMode: mode, agendaOffset: 0 });
}
