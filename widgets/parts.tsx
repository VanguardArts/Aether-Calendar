import React from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";

import { t } from "@/lib/i18n";
import { WIDGET_THEME as T } from "@/lib/widgets/theme";

function Button({ glyph, label, action, uri }: { glyph: string; label: string; action: string; uri?: string }) {
  return (
    <FlexWidget
      clickAction={action}
      clickActionData={uri ? { uri } : undefined}
      accessibilityLabel={label}
      style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: T.chip, marginLeft: 6 }}
    >
      <TextWidget text={glyph} style={{ fontSize: 17, color: T.text, fontWeight: "700" }} />
    </FlexWidget>
  );
}

export function Frame({ title, prev, next, children }: { title: string; prev: string; next: string; children: React.ReactNode }) {
  return (
    <FlexWidget style={{ height: "match_parent", width: "match_parent", flexDirection: "column", backgroundColor: T.bg, borderRadius: 24, padding: 14 }}>
      <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", marginBottom: 8 }}>
        <FlexWidget clickAction="OPEN_APP" style={{ flex: 1, flexDirection: "column" }}>
          <TextWidget text={title} maxLines={1} truncate="END" style={{ fontSize: 16, fontWeight: "700", color: T.text }} />
        </FlexWidget>
        <Button glyph="⌕" label={t("search")} action="OPEN_URI" uri="aethercalendar:///search" />
        <Button glyph="‹" label={t("previous")} action={prev} />
        <Button glyph="›" label={t("next")} action={next} />
      </FlexWidget>
      {children}
    </FlexWidget>
  );
}

export function Note({ text }: { text: string }) {
  return (
    <FlexWidget style={{ flex: 1, width: "match_parent", alignItems: "center", justifyContent: "center" }}>
      <TextWidget text={text} style={{ fontSize: 13, color: T.muted, textAlign: "center" }} />
    </FlexWidget>
  );
}
