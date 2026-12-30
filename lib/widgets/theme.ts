/**
 * Dark-first palette for the home-screen widgets. Mirrors the app's "Aether"
 * tokens so the launcher widgets feel like an extension of the calendar.
 */

import colors from "@/constants/colors";

/** react-native-android-widget types colors as `#${string}` literals. */
export type WidgetColor = `#${string}`;

export const hex = (c: string): WidgetColor => c as WidgetColor;

export const TRANSPARENT: WidgetColor = "#00000000";

export const WIDGET_THEME = {
  bg: hex(colors.dark.background),
  card: hex(colors.dark.card),
  chip: hex(colors.dark.secondary),
  text: hex(colors.dark.text),
  muted: hex(colors.dark.mutedForeground),
  primary: hex(colors.dark.primary),
  primaryText: hex(colors.dark.primaryForeground),
  border: hex(colors.dark.border),
  accent: hex(colors.dark.accent),
} as const;
